// What is heard on board: engines at the revs on the panel, and files only when a boat needs them.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34400 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function aboard(page, boat) {
  page.errors = []; page.files = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('request', r => { const at = r.url().indexOf('/assets/sound/'); if (at > 0) page.files.push(r.url().slice(at + 14)); });
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(id => { const pick = document.getElementById('introBoat'); pick.value = id; pick.onchange(); }, boat);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > 1);
}

test('a sailing boat fetches water, wind and cloth, and nothing of what she has not got', async ({ page }) => {
  await aboard(page, 'dinghy');
  await expect.poll(() => page.files.includes('klukken.mp3') || page.files.includes('skrog.mp3')).toBe(true);
  await page.waitForTimeout(3000);
  expect(page.files.filter(f => /^(v8|rib|six|four|jet)-|^(bobler|skruevand|kaede|horn|faerge|stoed|aare)/.test(f))).toEqual([]);
  expect(new Set(page.files).size).toBe(page.files.length);
  expect(page.errors).toEqual([]);
});

test('the anchor is heard with its own recordings the first time it goes: they are there before anyone lets go', async ({ page }) => {
  await aboard(page, 'mahogni');
  await expect.poll(() => page.evaluate(() => ['ud', 'tov', 'hal', 'haand', 'plask', 'bund', 'laas'].filter(n => !TackSoundBank.get('anker-' + n)))).toEqual([]);
  expect(await page.evaluate(() => !!SAILING_GAME.state.gear?.anchor)).toBe(false);
  expect(page.errors).toEqual([]);
});

test('the ferry fires at the revs on her panel, each diesel by itself', async ({ page }) => {
  await aboard(page, 'ferry');
  await expect.poll(() => page.files.filter(f => /^six-/.test(f)).length).toBe(4);
  expect(page.files.filter(f => /^(v8|rib)-/.test(f))).toEqual([]);
  const heard = await page.evaluate(async () => {
    await TackEngineVoice.recorded(new OfflineAudioContext(1, 1, 22050), 'six');
    const out = [];
    // One diesel is stopped while the other is listened to.
    for (const rpm of [650, 1530, 2500]) for (const side of [0, 1]) {
      const rate = 22050, ctx = new OfflineAudioContext(1, rate * 5, rate), voice = TackFerryAudio.create(ctx, ctx.destination);
      const state = t => ({ boatId: 'ferry', time: t, motor: { shaft: 0, throttle: 0, thrust: 0, ramp: 0, horn: 0, diesels: [0, 1].map(i => ({ shown: i === side ? rpm : 0, load: .4 })) } });
      for (let t = .01; t < 5; t += .1) ctx.suspend(t).then(() => { voice.update(state(t), 1); ctx.resume(); });
      // The strongest tone near the firing tone, revs / 20 for a four-stroke six.
      const d = (await ctx.startRendering()).getChannelData(0).slice(rate), fire = rpm / 20; let best = 0, at = 0;
      for (let f = fire * .9; f < fire * 1.1; f += fire / 1000) { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const q = 2 * Math.PI * f * i / rate, w = .5 - .5 * Math.cos(2 * Math.PI * i / d.length); a += w * d[i] * Math.cos(q); b += w * d[i] * Math.sin(q); } const p = Math.hypot(a, b); if (p > best) { best = p; at = f; } }
      out.push(at / fire);
    }
    return out;
  });
  for (const ratio of heard) expect(Math.abs(ratio - 1)).toBeLessThan(.005);
  // The panel shows what the engines run at, at rest and on the way up.
  const panel = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => { const d = SAILING_GAME.state.motor.diesels; done({ mean: (d[0].shown + d[1].shown) / 2, text: +document.getElementById('bridgeRevs').textContent.replace(/\D/g, '') }); }))));
  const idle = await panel(); expect(idle.mean).toBeGreaterThan(620); expect(idle.mean).toBeLessThan(680); expect(Math.abs(idle.text - idle.mean)).toBeLessThan(60);
  await page.keyboard.down('KeyW'); await page.waitForFunction(() => SAILING_GAME.state.motor.diesels[0].shown > 1500, null, { timeout: 40000 });
  const more = await panel(); expect(Math.abs(more.text - more.mean)).toBeLessThan(200); await page.keyboard.up('KeyW');
  expect(page.errors).toEqual([]);
});

// Listens to one craft for some seconds. state(t) is what the game would hand over.
const listener = `
  const share = (d, rate, split) => { // how much of the sound lies above 'split' Hz
    let low = 0, all = 0, sum = 0; const c = 1 - Math.exp(-2 * Math.PI * split / rate); let q = 0, r = 0;
    for (const v of d) { q += c * (v - q); r += c * (q - r); low += r * r; all += v * v; sum += Math.abs(v); }
    return { loud: Math.sqrt(all / d.length), high: 1 - Math.sqrt(low / all) };
  };
  const listen = async (make, state, seconds, windows, rate = 22050) => {
    const ctx = new OfflineAudioContext(1, rate * seconds, rate), voice = make(ctx);
    for (let t = .01; t < seconds; t += 1 / 60) ctx.suspend(t).then(() => { voice.update(state(ctx.currentTime), 1); ctx.resume(); });
    const d = (await ctx.startRendering()).getChannelData(0); let jump = 0, at = 0;
    // A click is a corner far sharper than anything around it.
    const n = 441; for (let b = n; b + 2 * n < d.length; b += n) { let worst = 0, sum = 0; for (let i = b; i < b + n; i++) { const h = Math.abs(d[i] - 2 * d[i - 1] + d[i - 2]); worst = Math.max(worst, h); } for (let i = b - n + 2; i < b + 2 * n; i++) { const h = d[i] - 2 * d[i - 1] + d[i - 2]; sum += h * h; } const r = worst / (Math.sqrt(sum / (3 * n - 2)) + 1e-4); if (r > jump && worst > .004) { jump = r; at = b / rate; } }
    return { windows: windows.map(([a, b]) => share(d.slice(a * rate, b * rate), rate, 600)), jump, at, peak: d.reduce((m, v) => Math.max(m, Math.abs(v)), 0) };
  };`;

test('a propeller lifted out of the water: rush and bubbles stop, and the engine opens up', async ({ page }) => {
  test.setTimeout(90000);
  await aboard(page, 'rib');
  const heard = await page.evaluate(async code => {
    const listen = new Function(code + 'return listen;')(), ctx = new OfflineAudioContext(1, 1, 22050);
    for (const kind of ['rib', 'v8', 'riva', 'jet']) await TackEngineVoice.recorded(ctx, kind);
    await TackSoundBank.loadAll(ctx, TackPropAudio.names);
    // Down, up in half a second, and down again, with the revs the physics gives.
    const u = t => t < 3 ? 1 : t < 3.5 ? 1 - (t - 3) * 2 : t < 6 ? 0 : t < 6.3 ? (t - 6) / .3 : 1;
    const out = {};
    for (const [boat, idle, low, top] of [['rib', 650, 4200, 6300], ['mahogni', 650, 3300, 4800], ['jetski', 1600, 5600, 8160]]) for (const gas of [0, 1]) {
      const rpm = t => gas ? low + (top - low) * (1 - u(t)) : idle;
      const state = t => ({ boatId: boat, time: t, vx: 6, vy: 0, motor: { slam: 0, wetArea: 0, horn: 0, engines: [0, 1].map(i => ({ rpm: rpm(t), shown: rpm(t) * (1 - i * .006), gear: gas, load: gas * .9, wet: u(t), under: u(t), exhaust: u(t), thrust: gas * u(t) * 5000, cut: !!gas && u(t) === 0 })) } });
      out[boat + gas] = await listen(c => TackOutboardAudio.create(c, c.destination), state, 9, [[1, 3], [4, 6], [7.4, 9]]);
    }
    return out;
  }, listener);
  for (const [name, h] of Object.entries(heard)) {
    const [down, up, again] = h.windows;
    expect(up.high, name + ' is brighter in the air').toBeGreaterThan(down.high + (name.endsWith('1') ? .08 : .015));
    expect(Math.abs(again.high - down.high), name + ' is deep again').toBeLessThan(.08);
    expect(h.jump, name + ' clicks at ' + h.at).toBeLessThan(16);
  }
  // At idle only the engine is left. With the gas on she cries out. The
  // bubbles in the water were turned down on the owner's word (round 7), so
  // less is lost when the propeller comes up.
  expect(heard.rib0.windows[1].loud).toBeLessThan(heard.rib0.windows[0].loud * .88);
  expect(heard.rib1.windows[1].loud).toBeGreaterThan(heard.rib1.windows[0].loud * 1.1);
  expect(page.errors).toEqual([]);
});

// The whole of what is heard on board, played through the way it goes to the ears.
const onboard = listener + `
  const hear = async (state, seconds, windows, game = {}, split = 600, fps = 60, rate = 22050) => {
    const ctx = new OfflineAudioContext(2, rate * seconds, rate), own = window.AudioContext; let broken = null;
    window.AudioContext = function () { return ctx; };
    const env = { ...SAILING_GAME.env, speed: 8, waveHeight: .5, chop: .4 };
    const audio = new TackSeaAudio({ volume: () => 1, mix: () => null, rain: () => 0, env: () => env, launch: () => null, ears: () => null, ...game });
    audio.start(); window.AudioContext = own;
    for (let t = .01; t < seconds; t += 1 / fps) ctx.suspend(t).then(() => { try { audio.update(state(ctx.currentTime), true); } catch (e) { broken ??= e; } ctx.resume(); });
    const out = await ctx.startRendering(); if (broken) throw broken;
    const l = out.getChannelData(0), r = out.getChannelData(1), sum = (d, a, b) => { let s = 0; for (let i = a * rate; i < b * rate; i++) s += d[i | 0] * d[i | 0]; return s; };
    let peak = 0, over = 0; for (const d of [l, r]) for (const v of d) { peak = Math.max(peak, Math.abs(v)); if (Math.abs(v) >= 1) over++; }
    return { peak, over, windows: windows.map(([a, b]) => ({ ...share(l.slice(a * rate, b * rate), rate, split), right: Math.sqrt(sum(r, a, b) / sum(l, a, b)) })) };
  };
  const rib = (t, more = {}, motor = {}) => ({ boatId: 'rib', time: t, x: 0, y: 0, theta: 0, vx: 18, vy: 0, speed: 18, sheet: 0, wind: { aws: 12, avx: -12, avy: 0 }, hydro: {}, ...more, motor: { slam: 0, wetArea: 4, horn: 0, throttle: 1, engines: [0, 1].map(i => ({ rpm: 5200, shown: 5200 - 30 * i, gear: 1, load: .9, wet: 1, under: 1, exhaust: 1, thrust: 5000, cut: false })), ...motor } });
  // A boat under sail. Everything else is worked out from her speed and the wind.
  const sails = (t, boat, v, aws, more = {}) => ({ boatId: boat, time: t, x: 0, y: -13000, theta: 0, vx: v, vy: 0, speed: v, sheet: .5, heel: .1, heaveVelocity: 0, pitchRate: 0, heelRate: 0, wind: { aws, tws: aws, avx: -aws, avy: 0 }, hydro: { slamSeverity: 0, rigWet: 0 }, sail: { load: .5, main: { area: 7, pressurePa: 20 } }, rig: { flutter: .001, flutterPhase: t * 12, mainDraftLoose: 0, midDraftLoose: 0, headDraftLoose: 0, rippleWind: 1, gybeImpact: 0 }, ...more });
  const only = k => () => ({ motor: 0, vand: 0, vind: 0, omgivelser: 0, [k]: 1 });
  const fetched = () => TackSoundBank.loadAll(new OfflineAudioContext(1, 1, 22050), ['klukken', 'skrog', 'skrog-fart', 'boelge-1', 'boelge-2', 'boelge-3', 'boelge-4', 'plask-1', 'plask-2', 'plask-3', 'vind', 'rig', 'dug', 'dug-1', 'dug-2', 'dug-3', 'dug-4', 'dug-5', 'smaeld-1', 'smaeld-2', 'knirk-2']);
  const eye = (x, y, z, look = 0) => { const e = new Float32Array(16), c = Math.cos(look), n = Math.sin(look); e[0] = n; e[2] = c; e[12] = x; e[13] = y; e[14] = z; return { matrixWorld: { elements: e } }; };`;

test('four volumes under the main one, kept until next time', async ({ page }) => {
  test.setTimeout(90000);
  await aboard(page, 'rib');
  const heard = await page.evaluate(async code => {
    const { hear, rib } = new Function(code + 'return {hear,rib};')(), out = {};
    await TackEngineVoice.recorded(new OfflineAudioContext(1, 1, 22050), 'rib');
    const all = { motor: 1, vand: 1, vind: 1, omgivelser: 1 }, none = { motor: 0, vand: 0, vind: 0, omgivelser: 0 };
    for (const [name, mix] of [['all', all], ['none', none], ...Object.keys(all).map(k => [k, { ...none, [k]: 1 }])]) out[name] = (await hear(t => rib(t), 3, [[1.5, 3]], { mix: () => mix, rain: () => 1 })).windows[0].loud;
    return out;
  }, onboard);
  expect(heard.none).toBeLessThan(1e-4);
  for (const name of ['motor', 'vand', 'vind', 'omgivelser']) { expect(heard[name], name).toBeGreaterThan(.002); expect(heard[name], name).toBeLessThan(heard.all); }
  const set = async (name, value) => page.evaluate(([n, v]) => { const s = document.getElementById('mix-' + n); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); }, [name, value]);
  await set('motor', 40); await set('vind', 0);
  await expect(page.locator('#mix-motor-value')).toHaveText('40 %');
  await page.reload(); await page.waitForFunction(() => window.SAILING_GAME);
  for (const [name, value] of [['motor', '40'], ['vand', '100'], ['vind', '0'], ['omgivelser', '100']]) await expect(page.locator('#mix-' + name)).toHaveValue(value);
  expect(page.errors).toEqual([]);
});

test('from afar only the deep notes of an engine are left, and it is heard where it is', async ({ page }) => {
  test.setTimeout(90000);
  await aboard(page, 'rib');
  const heard = await page.evaluate(async code => {
    const { hear, rib, eye } = new Function(code + 'return {hear,rib,eye};')(), out = {};
    await TackEngineVoice.recorded(new OfflineAudioContext(1, 1, 22050), 'rib');
    const mix = () => ({ motor: 1, vand: 1, vind: 0, omgivelser: 0 });
    // Looking along her course from behind, from far behind, with her on either hand, and with the head in the water.
    for (const [name, ears] of [['near', { eye: eye(-15, 4, 0) }], ['far', { eye: eye(-400, 4, 0) }], ['left', { eye: eye(0, 4, 40) }], ['right', { eye: eye(0, 4, -40) }], ['dunked', { eye: eye(-3, .1, 0), head: true }]]) {
      const wave = SailPhysics.waveHeightAt; if (name === 'dunked') SailPhysics.waveHeightAt = () => 0;
      out[name] = (await hear(t => rib(t), 3, [[1.5, 3]], { mix, ears: () => ears }, 1500)).windows[0]; SailPhysics.waveHeightAt = wave;
    }
    return out;
  }, onboard);
  expect(heard.far.loud).toBeLessThan(heard.near.loud * .35); expect(heard.far.loud).toBeGreaterThan(heard.near.loud * .02);
  expect(heard.far.high).toBeLessThan(heard.near.high * .6);
  expect(heard.dunked.high).toBeLessThan(heard.near.high * .6);
  expect(heard.right.right).toBeGreaterThan(1.3); expect(heard.left.right).toBeLessThan(1 / 1.3);
  expect(page.errors).toEqual([]);
});

test('everything at once is loud, but never over the top', async ({ page }) => {
  test.setTimeout(90000);
  await aboard(page, 'rib');
  const heard = await page.evaluate(async code => {
    const { hear, rib } = new Function(code + 'return {hear,rib};')();
    const ctx = new OfflineAudioContext(1, 1, 22050); await TackEngineVoice.recorded(ctx, 'rib'); await TackSoundBank.loadAll(ctx, TackPropAudio.names);
    const state = t => rib(t, { wind: { aws: 25, avx: -25, avy: 0 }, gear: { anchor: { run: 2.5, rode: 0, fall: null } }, touch: { n: Math.floor(t * 3), hull: t, slide: 2, load: 5, last: { energy: 60000, mass: 2000, soft: false } } }, { slam: t % .8 < .1 ? 4 : 0, horn: 1, engines: [0, 1].map(i => ({ rpm: 6200, shown: 6200 - 40 * i, gear: 1, load: 1, wet: .5, under: .5, exhaust: .5, thrust: 7000, cut: false })) });
    return hear(state, 6, [[1, 6]], { rain: () => 1 });
  }, onboard);
  expect(heard.over).toBe(0); expect(heard.peak).toBeLessThan(.98); expect(heard.windows[0].loud).toBeGreaterThan(.1);
  expect(page.errors).toEqual([]);
});

test('water along the hull: lapping at rest, a rush with the speed, and gone when a foiler lifts', async ({ page }) => {
  test.setTimeout(120000);
  await aboard(page, 'dinghy');
  const heard = await page.evaluate(async code => {
    const { hear, sails, only, fetched } = new Function(code + 'return {hear,sails,only,fetched};')(), out = {}, mix = only('vand'); await fetched();
    const run = async (state, windows, fps = 15) => (await hear(state, windows.at(-1)[1], windows, { mix }, 600, fps)).windows;
    for (const boat of ['laser', 'skiff', 'dinghy', 'yacht', 'ac75', 'ac72', 'ferry', 'windsurfer']) out[boat] = (await run(t => sails(t, boat, t < 2 ? 0 : t < 4 ? 2 : 6, 6, boat[0] === 'a' ? { foiling: { hullWetFraction: .35, liftFraction: .1 } } : {}), [[1, 2], [3, 4], [5, 6]])).map(w => w.loud);
    // In the water, clear of it at the same speed, and down again.
    out.flight = await run(t => sails(t, 'ac75', 14, 6, { foiling: { hullWetFraction: t < 2 || t > 4 ? .3 : 0, liftFraction: 1 } }), [[1, 2], [3, 4], [5, 6]]);
    // The same blow on four hulls, once each second.
    for (const boat of ['laser', 'yacht', 'ac75', 'rib', 'mahogni']) { const blow = t => t % 1 > .5 && t % 1 < .56, hard = TackHullAudio.HULLS[boat].hard; out['slap ' + boat] = (await run(t => sails(t, boat, .1, 1, hard ? { hydro: { slamSeverity: blow(t) ? hard : 0 }, ...(boat === 'ac75' ? { foiling: { hullWetFraction: .3, liftFraction: 0, slamSeverity: blow(t) ? hard : 0 } } : {}) } : { motor: { wetArea: 3, slam: blow(t) ? 3 : 0, engines: [0, 1].map(() => ({ rpm: 0, shown: 0, gear: 0, load: 0, wet: 1, under: 1, exhaust: 1, thrust: 0 })) } }), [[.6, 1.45], [1.5, 1.8], [2.5, 2.8]], 60)).slice(1); }
    // Thrown off at 1 s, the rider lands half a second later.
    out.thrown = (await run(t => sails(t, 'jetski', .1, 1, { motor: { wetArea: 1, slam: 0, engines: [{ rpm: 0, shown: 0, gear: 0, load: 0, wet: 1, under: 1, exhaust: 1, thrust: 0 }], rider: { on: t < 1, away: Math.max(0, t - 1) } } }), [[.6, 1.4], [1.5, 2]], 60)).map(w => w.loud);
    return out;
  }, onboard);
  for (const boat of ['laser', 'skiff', 'dinghy', 'yacht', 'ac75', 'ac72', 'ferry', 'windsurfer']) { const [rest, slow, fast] = heard[boat]; expect(rest, boat + ' at rest').toBeGreaterThan(.0008); expect(slow, boat + ' never falls silent on the way').toBeGreaterThan(rest * .6); expect(fast, boat + ' fast').toBeGreaterThan(slow * 1.4); }
  const [wet, clear, again] = heard.flight; expect(clear.loud).toBeLessThan(wet.loud * .25); expect(clear.loud).toBeGreaterThan(wet.loud * .01); expect(again.loud).toBeGreaterThan(wet.loud * .8);
  // Rubber thuds, a light shell knocks.
  for (const name of ['slap laser', 'slap yacht', 'slap ac75', 'slap rib', 'slap mahogni']) for (const w of heard[name]) expect(w.loud, name).toBeGreaterThan(.006);
  expect(heard.thrown[1]).toBeGreaterThan(heard.thrown[0] * 3);
  expect(heard['slap laser'][0].high).toBeGreaterThan(heard['slap rib'][0].high * .9);
  expect(page.errors).toEqual([]);
});

test('sails are heard to flap when they are seen to, crack as they fill, and the wind follows what she feels', async ({ page }) => {
  test.setTimeout(120000);
  await aboard(page, 'dinghy');
  const heard = await page.evaluate(async code => {
    const { hear, sails, only, fetched } = new Function(code + 'return {hear,sails,only,fetched};')(), out = {}, mix = only('vind'); await fetched();
    // Full, let out, and hauled in again in half a second.
    const u = t => t < 3 ? 0 : t < 6 ? 1 : Math.max(0, 1 - (t - 6) * 2), loose = t => ({ rig: { ...sails(t, 'laser', 3, 9).rig, flutter: .001 + .045 * u(t), mainDraftLoose: u(t), midDraftLoose: u(t), headDraftLoose: u(t) } });
    out.sail = (await hear(t => sails(t, 'laser', 3, 9, loose(t)), 9, [[1.5, 3], [3.5, 6], [7.5, 9]], { mix })).windows;
    // How many flaps, and how many cracks, for how many times the cloth swung over.
    const shot = TackSoundBank.shot, count = {}; TackSoundBank.shot = (...a) => { const k = a[1].replace(/-.*/, ''); count[k] = (count[k] || 0) + 1; return shot(...a); };
    const ctx = new OfflineAudioContext(1, 22050 * 8, 22050), noise = ctx.createGain(), voice = TackSailAudio.create(ctx, ctx.destination, { noise });
    for (const fps of [60, 20]) { const from = { ...count }; for (let t = 0; t < 8; t += 1 / fps) { Object.defineProperty(ctx, 'currentTime', { value: t + (fps < 60 ? 100 : 0), configurable: true }); voice.update(sails(t, 'laser', 3, 9, loose(t)), 1); } out['at ' + fps] = { flaps: (count.dug || 0) - (from.dug || 0), cracks: (count.smaeld || 0) - (from.smaeld || 0) }; voice.update({ ...sails(0, 'yacht', 3, 9) }, 1); }
    TackSoundBank.shot = shot; out.swings = 3 * 12 / Math.PI;
    out.wind = {}; for (const aws of [3, 7, 12, 20]) out.wind[aws] = (await hear(t => sails(t, 'yacht', 3, aws), 4, [[2, 4]], { mix }, 300)).windows[0];
    return out;
  }, onboard);
  const [full, slack, again] = heard.sail; expect(slack.loud).toBeGreaterThan(full.loud * 1.6); expect(again.loud).toBeLessThan(slack.loud * .7);
  for (const fps of [60, 20]) { const h = heard['at ' + fps]; expect(Math.abs(h.flaps - heard.swings), fps + ' pictures a second').toBeLessThan(3); expect(h.cracks).toBe(1); }
  const w = heard.wind; for (const [a, b] of [[3, 7], [7, 12], [12, 20]]) expect(w[b].loud, b + ' m/s').toBeGreaterThan(w[a].loud * 1.25);
  expect(w[20].high).toBeGreaterThan(w[7].high);
  expect(page.errors).toEqual([]);
});

test('the winch clicks while a sailor turns it, and is silent while nobody does', async ({ page }) => {
  await aboard(page, 'yacht');
  const clicks = await page.evaluate(() => {
    const ctx = new OfflineAudioContext(1, 22050, 22050), noise = ctx.createGain(), voice = TackSailAudio.create(ctx, ctx.destination, { noise }), s = { ...SAILING_GAME.state, sheet: .5 };
    const set = AudioParam.prototype.setValueAtTime; let calls = 0, now = 0; AudioParam.prototype.setValueAtTime = function (...a) { calls++; return set.apply(this, a); };
    Object.defineProperty(ctx, 'currentTime', { get: () => now, configurable: true });
    const turn = winch => { const from = calls; for (let i = 0; i < 88; i++) { now += 1 / 22; voice.update(s, 1, winch); } return (calls - from) / 2; };
    turn(0); const out = { rest: turn(0), work: turn(1) }; AudioParam.prototype.setValueAtTime = set; return out;
  });
  expect(clicks.rest).toBe(0);
  // Four seconds at some four and a half clicks a second.
  expect(clicks.work).toBeGreaterThan(14); expect(clicks.work).toBeLessThan(22);
  expect(page.errors).toEqual([]);
});

test('every boat has her own hull, rig and distance, by the name the game calls her', async ({ page }) => {
  await aboard(page, 'dinghy');
  const { ids, hulls, rigs, near, motor } = await page.evaluate(() => ({ ids: [...document.getElementById('introBoat').options].map(o => o.value), hulls: Object.keys(TackHullAudio.HULLS), rigs: Object.keys(TackSailAudio.RIGS), near: Object.keys(TackSeaAudio.NEAR),
    motor: SailingBoats.ALL.filter(c => c.kind === 'motor').map(c => c.id) }));
  expect(ids.length).toBeGreaterThan(9); expect(ids).toContain('laser');
  expect([...hulls].sort()).toEqual([...ids].sort()); expect([...near].sort()).toEqual([...ids].sort());
  // Boats without an entry here are those under engine, or with a voice of their own (the windsurfer).
  expect(ids.filter(id => !rigs.includes(id)).sort()).toEqual([...motor].sort());
  for (const id of rigs) expect(ids).toContain(id);
});

test('the cloth of the Laser is heard to flap each time her leech swings back, and not while it stands full', async ({ page }) => {
  test.setTimeout(90000);
  await aboard(page, 'laser');
  const heard = await page.evaluate(() => {
    const P = SailPhysics, K = SailingCloth, sim = TackSimulation, out = {}, shot = TackSoundBank.shot, D = P.DEG; let flaps = 0;
    const ctx = new OfflineAudioContext(1, 22050, 22050), noise = ctx.createGain(); TackSoundBank.shot = (c, name) => { if (/^dug-/.test(name)) flaps++; return null; };
    let now = 0; Object.defineProperty(ctx, 'currentTime', { get: () => now, configurable: true });
    for (const [name, trim] of [['full', .75], ['loose', 0]]) {
      const env = { ...P.DEFAULT_ENV, boatId: 'laser', difficulty: 'easy', windReferenceHeight: 2, speed: 8, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, helmHold: true }, theta = 30 * D;
      const s = sim.createBoat('laser', { x: 0, y: -13000, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta), sheet: P.sheetFromTrim(trim, 'laser'), crewPose: 2 }, env), voice = TackSailAudio.create(ctx, ctx.destination, { noise });
      let turns = 0, from = 0, side = 0, end = 0;
      for (let i = 0; i < 14 * 60; i++) {
        const off = P.wrap(theta - s.theta); sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), trim: 0, crewPose: 2, difficulty: 'easy' }, env, 1 / 60); now += 1 / 60;
        if (i === 6 * 60) flaps = 0;
        voice.feel(s); if (i % 3 === 0) voice.update(s, 1);
        // The tip of the leech at mid height, counted by itself in every step.
        const net = K.of(s), l = 6 * K.WIDE, n = l + K.COLS, way = (net.x[n] - net.x[l]) * Math.sin(net.boom) + (net.z[n] - net.z[l]) * Math.cos(net.boom);
        if (side * (way - end) >= 0) { end = way; side ||= 1; } else if (Math.abs(way - end) > .08) { if (i > 6 * 60) turns++; side = -side; end = way; }
      }
      out[name] = { flaps: flaps / 8, turns: turns / 8 };
    }
    TackSoundBank.shot = shot; return out;
  });
  expect(heard.full.flaps).toBeLessThan(1.5); expect(heard.loose.turns).toBeGreaterThan(3);
  // Low and high in the sail, each by itself.
  expect(heard.loose.flaps / heard.loose.turns).toBeGreaterThan(1.3); expect(heard.loose.flaps / heard.loose.turns).toBeLessThan(2.7);
  expect(page.errors).toEqual([]);
});

test('chain, blows and horn sound as long, as deep and as hard as they are', async ({ page }) => {
  test.setTimeout(90000);
  await aboard(page, 'ferry');
  const heard = await page.evaluate(async code => {
    const listen = new Function(code + 'return listen;')(), ctx = new OfflineAudioContext(1, 1, 22050), out = {};
    await TackSoundBank.loadAll(ctx, ['kaede', 'horn', 'stoed-1', 'stoed-2', 'stoed-3', 'stoed-4', 'stoed-5', 'plask-1', 'plask-2', 'plask-3']);
    const gear = (more, sec, windows) => listen(c => TackGearAudio.create(c, c.destination), more, sec, windows);
    // The chain runs from 1 to 4 s, slowly and then fast.
    const run = t => t < 1 || t > 4 ? 0 : t < 2.5 ? .6 : 2.6;
    out.chain = await gear(t => ({ boatId: 'yacht', time: t, gear: { anchor: { run: run(t), rode: Math.max(0, t - 1), chain: 40, fall: null, state: 'down' } } }), 6, [[.3, .9], [1.5, 2.4], [3, 3.9], [5, 6]]);
    // The same blow from a dinghy, from a ferry, and with rubber between.
    const blow = (boat, mass, energy, soft) => gear(t => ({ boatId: boat, time: t, gear: {}, touch: { n: t < 1 ? 0 : 1, hull: 0, slide: 0, load: 0, last: { energy, mass, soft } } }), 2.4, [[1, 1.4]]);
    out.light = await blow('laser', 140, 9000, false); out.heavy = await blow('ferry', 60000, 9000, false); out.soft = await blow('yacht', 9000, 9000, true); out.hard = await blow('yacht', 9000, 9000, false); out.gentle = await blow('yacht', 9000, 300, false);
    // Onto the sand at 1 s, dragged to a stop at 3 s. A quay is no sand, and a buoy is not either.
    const ashore = (dockId, point) => gear(t => ({ boatId: 'yacht', time: t, gear: {}, vx: t < 1 ? 2.5 : Math.max(0, 2.5 - 1.25 * (t - 1)), vy: 0, ground: { contact: t > 1, dockId, point, peak: 30000 } }), 5, [[.3, .9], [1.05, 2], [4, 5]]);
    out.sand = await ashore(undefined, { bedHeight: -2 }); out.quay = await ashore('quay', {}); out.buoy = await ashore(undefined, {});
    out.horn = await listen(c => TackFerryAudio.create(c, c.destination), t => ({ boatId: 'ferry', time: t, motor: { shaft: 0, throttle: 0, thrust: 0, ramp: 0, horn: t > 1 && t < 3 ? 1 : 0, diesels: [0, 1].map(() => ({ shown: 0, load: 0 })) } }), 5, [[.3, .9], [1.4, 2.9], [4, 5]]);
    return out;
  }, listener);
  const loud = name => heard[name].windows.map(w => w.loud);
  const [before, slow, fast, after] = loud('chain'); expect(before).toBeLessThan(1e-3); expect(slow).toBeGreaterThan(.004); expect(fast).toBeGreaterThan(slow * 1.3); expect(after).toBeLessThan(fast * .1);
  expect(heard.light.windows[0].high).toBeGreaterThan(heard.heavy.windows[0].high * 1.15);
  expect(loud('soft')[0]).toBeLessThan(loud('hard')[0] * .8); expect(loud('gentle')[0]).toBeLessThan(loud('hard')[0] * .5);
  const [afloat, dragged, still] = loud('sand'); expect(afloat).toBeLessThan(1e-3); expect(dragged).toBeGreaterThan(.02); expect(still).toBeLessThan(dragged * .05); expect(loud('quay')[1]).toBeLessThan(1e-3); expect(loud('buoy')[1]).toBeLessThan(1e-3);
  const [quiet, blast, gone] = loud('horn'); expect(blast).toBeGreaterThan(.05); expect(quiet).toBeLessThan(blast * .05); expect(gone).toBeLessThan(blast * .05);
  expect(page.errors).toEqual([]);
});

test('few pictures a second change nothing, for any boat', async ({ page }) => {
  test.setTimeout(150000);
  await aboard(page, 'dinghy');
  const heard = await page.evaluate(async code => {
    const { hear, rib, sails, fetched } = new Function(code + 'return {hear,rib,sails,fetched};')(), out = {}; await fetched();
    const ctx = new OfflineAudioContext(1, 1, 22050); for (const kind of ['v8', 'riva', 'rib', 'jet', 'six']) await TackEngineVoice.recorded(ctx, kind); await TackSoundBank.loadAll(ctx, TackPropAudio.names);
    const diesels = [0, 1].map(i => ({ rpm: 1500, shown: 1500 - 9 * i, load: .5, under: 1, exhaust: 0 }));
    const state = boat => t => boat === 'ferry' ? { ...sails(t, 'ferry', 5, 8), motor: { shaft: .6, throttle: .6, thrust: 7000, ramp: 0, horn: 0, diesels } } : ['rib', 'jetski', 'mahogni'].includes(boat) ? { ...rib(t), boatId: boat } : sails(t, boat, 5, 9, boat[0] === 'a' ? { foiling: { hullWetFraction: .3, liftFraction: .5 } } : {});
    for (const boat of ['laser', 'skiff', 'dinghy', 'yacht', 'ac75', 'ac72', 'windsurfer', 'ferry', 'rib', 'jetski', 'mahogni']) { out[boat] = []; for (const fps of [60, 12]) { const h = await hear(state(boat), 5, [[2, 5]], {}, 600, fps); out[boat].push({ loud: h.windows[0].loud, over: h.over }); } }
    return out;
  }, onboard);
  for (const [boat, [quick, slow]] of Object.entries(heard)) { expect(quick.loud, boat).toBeGreaterThan(.008); expect(Math.abs(slow.loud / quick.loud - 1), boat).toBeLessThan(.2); expect(quick.over + slow.over, boat).toBe(0); }
  expect(page.errors).toEqual([]);
});

test('who recorded the sounds stands in small print under Om spillet, and nowhere else', async ({ page }) => {
  await aboard(page, 'dinghy');
  await page.click('#preferencesButton');
  const print = page.locator('#soundCredits'); await expect(print).toBeHidden(); await expect(print).toBeEmpty();
  await page.locator('#aboutGame summary').click(); await expect(print).toBeVisible();
  const { rows, sources } = await print.evaluate(node => ({ rows: [...node.children].map(r => ({ text: r.textContent, links: [...r.querySelectorAll('a')].map(a => a.href) })), sources: TackSoundBank.credits() }));
  // The menu names those the law asks for (CC BY); docs/LYDKILDER.md keeps every one.
  const owed = sources.filter(s => s.licence.startsWith('CC BY'));
  expect(sources.length).toBeGreaterThan(20); expect(rows.length).toBe(owed.length); expect(rows.length).toBe(9);
  sources.forEach(s => expect(s.licence).toMatch(/^(CC0 1\.0|CC BY [34]\.0|Public domain)$/));
  owed.forEach((s, i) => { expect(rows[i].text).toContain(s.title); expect(rows[i].text).toContain(s.by); expect(rows[i].links[0]).toBe(new URL(s.link).href); expect(rows[i].links[1]).toContain('creativecommons.org'); });
  for (const needed of ['OpenStreetMap', 'ODbL', 'EMODnet', 'Copernicus WorldDEM-30']) await expect(page.locator('#aboutGame')).toContainText(needed);
  const { readFileSync, readdirSync } = require('node:fs'), notes = readFileSync('docs/LYDKILDER.md', 'utf8'), names = await page.evaluate(() => TackSoundBank.names);
  for (const s of sources) expect(notes, s.title).toContain(s.title.replace(/^BOAT\w+-?\w*_|^WIND_/, '').split(';')[0]);
  // Every clip the game knows is there, and small enough that nobody waits for it.
  const files = readdirSync('assets/sound'); for (const name of names) expect(files).toContain(name + '.mp3');
  expect(files.reduce((sum, f) => sum + readFileSync('assets/sound/' + f).length, 0)).toBeLessThan(2e6);
});
