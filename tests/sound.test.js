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

test('nobody fetches the sound of an engine she has not got', async ({ page }) => {
  await aboard(page, 'dinghy');
  await page.waitForTimeout(3000);
  expect(page.files.filter(f => /^(v8|rib|six|four|jet)-/.test(f))).toEqual([]);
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
    for (const kind of ['rib', 'v8', 'jet']) await TackEngineVoice.recorded(ctx, kind);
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
  // At idle only the engine is left. With the gas on she cries out.
  expect(heard.rib0.windows[1].loud).toBeLessThan(heard.rib0.windows[0].loud * .75);
  expect(heard.rib1.windows[1].loud).toBeGreaterThan(heard.rib1.windows[0].loud * 1.1);
  expect(page.errors).toEqual([]);
});
