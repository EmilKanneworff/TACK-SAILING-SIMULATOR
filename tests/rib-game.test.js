// RIB 600 in the game itself: the picker, her bar and keys, cameras, water and sound.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
// One server for each worker, so the tests can run side by side.
const PORT = String(34600 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function aboard(page, boat = 'rib') {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(boat => { document.querySelector('#boatPicker [data-boat="'+boat+'"]').click(); }, boat);
  await page.click('#startButton');
  // Open water, clear of the harbour.
  await page.evaluate(() => { const s = SAILING_GAME.state; s.x = 0; s.y = -13000; });
  await page.waitForFunction(() => SAILING_GAME.state.motor?.engines);
  return errors;
}
const motor = page => page.evaluate(() => {
  const m = SAILING_GAME.state.motor;
  return { order: m.order, bow: m.bow, lights: m.lights, horn: m.horn, gears: m.engines.map(e => e.gear), rpm: Math.min(...m.engines.map(e => e.rpm)) };
});

test('the picker shows RIB 600, and she has her own bar and help', async ({ page }) => {
  const errors = await aboard(page);
  await page.keyboard.press('KeyB');
  const card = page.locator('[data-boat="rib"]');
  await expect(card).toContainText('RIB 600');
  await expect(card).toContainText('To motorer · 600 hk');
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  // The card's picture: loaded, in the card's 1.6 : 1, and sharp enough. The
  // renders are redone now and then (806 wide since 31 Dec), so not one width.
  const [width, height] = await card.locator('img').evaluate(img => img.decode().then(() => [img.naturalWidth, img.naturalHeight]));
  expect(width).toBeGreaterThanOrEqual(800);
  expect(width / height).toBeCloseTo(1.6, 1);
  await page.click('[data-close="boatPicker"]');
  await expect(page.locator('#gearDials .dial-name')).toHaveText(['Drej', 'Drej', 'Nøglen', 'Ned', 'Op', 'Vip', 'Auto', 'Trosser', 'Brems', 'Lanterner', 'Horn', 'Anker', 'Fra land', 'Vandsport', 'Detaljer']);
  await expect(page.locator('#craftLever')).toBeVisible();
  for (const other of ['#bridgePanel', '#enginePanel', '#sheetControl']) await expect(page.locator(other)).toBeHidden();
  await page.keyboard.press('?');
  await expect(page.locator('.craft-help')).toBeVisible();
  await expect(page.locator('.craft-help h2')).toHaveText('Gas. Rat. Bølger.');
  await expect(page.locator('#telltaleHelp')).toBeHidden();
  await page.click('[data-close="help"]');
  // Another boat gets her own bar and the common help back.
  await page.evaluate(() => document.querySelector('[data-boat="yacht"]').click());
  await expect(page.locator('#gearDials [data-dial=turnPort]')).toHaveCount(0);
  await expect(page.locator('#sheetControl')).toBeVisible();
  expect(errors).toEqual([]);
});

test('lever, neutral, brake and the turn on the spot work from the keys', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await aboard(page);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(700); await page.keyboard.up('ArrowUp');
  await expect(page.locator('#craftOrder')).toContainText('Frem');
  await expect.poll(async () => (await motor(page)).rpm, { timeout: 20000 }).toBeGreaterThan(1500);
  expect((await motor(page)).gears).toEqual([1, 1]);
  await page.keyboard.press('KeyN');
  await expect(page.locator('#craftOrder')).toContainText('Neutral');
  await page.keyboard.press('KeyX');
  await expect(page.locator('#craftPanel [data-stand]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#craftPanel [data-stand]')).toHaveAttribute('aria-pressed', 'false', { timeout: 40000 });
  await page.evaluate(() => { const s = SAILING_GAME.state; s.vx = s.vy = 0; });
  // Q turns her to port: the port engine goes astern and the other ahead.
  const from = await page.evaluate(() => SAILING_GAME.state.theta);
  await page.keyboard.down('KeyQ');
  await expect.poll(async () => (await motor(page)).gears, { timeout: 15000 }).toEqual([-1, 1]);
  await page.waitForTimeout(2500);
  await page.keyboard.up('KeyQ');
  expect(await page.evaluate(() => SAILING_GAME.state.theta) - from).toBeGreaterThan(.05);
  await expect.poll(async () => (await motor(page)).bow).toBe(0);
  await page.keyboard.press('KeyL');
  await expect.poll(async () => (await motor(page)).lights).toBe(true);
  await page.keyboard.down('KeyT');
  await expect.poll(async () => (await motor(page)).horn).toBe(1);
  await page.keyboard.up('KeyT');
  // Nothing to tie up to out here, and she says why.
  await page.keyboard.press('KeyH'); await page.keyboard.press('Digit4'); await page.keyboard.press('Escape');
  await expect(page.locator('#toast')).toContainText('bro');
  expect(errors).toEqual([]);
});

test('U tilts the engines right out of the water with one press and down with the next, and way on keeps them down', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page), look = () => page.evaluate(() => { const m = SAILING_GAME.state.motor; return { angle: m.trim * 180 / Math.PI, auto: m.trimAuto, wet: Math.max(...m.engines.map(e => e.wet)) }; }), angle = async () => (await look()).angle;
  await page.keyboard.press('KeyU'); await expect.poll(angle, { timeout: 25000 }).toBeGreaterThan(71);
  expect((await look()).wet).toBeLessThan(.1); await expect(page.locator('#gearDials [data-dial=trimOut] .dial-figure')).toHaveText('Op');
  await page.keyboard.press('KeyU'); await expect.poll(angle, { timeout: 25000 }).toBeLessThan(0); await expect.poll(async () => (await look()).auto).toBe(true);
  // The same key again stops them on the way.
  await page.keyboard.press('KeyU'); await expect.poll(angle, { timeout: 25000 }).toBeGreaterThan(20); await page.keyboard.press('KeyU'); await page.waitForTimeout(300);
  const half = await angle(); expect(half).toBeLessThan(68); await page.waitForTimeout(900); expect(Math.abs(await angle() - half)).toBeLessThan(.5);
  await page.keyboard.press('KeyJ'); await expect.poll(angle, { timeout: 25000 }).toBeLessThan(0);
  // At speed they go to the end of the trim range and no further.
  // Held until the lever is well forward: on a busy machine 1.5 s gives few frames.
  await page.keyboard.down('ArrowUp'); await expect.poll(() => page.evaluate(() => SAILING_GAME.state.motor.order), { timeout: 15000 }).toBeGreaterThan(.8); await page.keyboard.up('ArrowUp'); await expect.poll(() => page.evaluate(() => Math.hypot(SAILING_GAME.state.vx, SAILING_GAME.state.vy)), { timeout: 30000 }).toBeGreaterThan(7);
  await page.keyboard.press('KeyU'); await expect(page.locator('#toast')).toContainText('helt trimmet op', { timeout: 15000 }); expect(await angle()).toBeLessThan(14.6);
  expect(errors).toEqual([]);
});

test('Shift with the lever keys trims the engines, and so do the dials on the right and the automatic', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await aboard(page);
  const trim = () => page.evaluate(() => { const m = SAILING_GAME.state.motor; return { angle: m.trim * 180 / Math.PI, auto: m.trimAuto, order: m.order }; });
  const dial = id => page.locator(`#gearDials [data-dial=${id}]`), auto = dial('trimAuto');
  // The trim has left the middle of the bar for the dials on the right.
  await expect(page.locator('.trim-control')).toBeHidden();
  await expect(auto).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.down('Shift'); await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await trim()).angle, { timeout: 15000 }).toBeGreaterThan(9);
  // Shift is let go first: the throttle must not run off with the key.
  await page.keyboard.up('Shift'); await page.waitForTimeout(400); await page.keyboard.up('ArrowUp');
  const after = await trim();
  expect(after.auto).toBe(false); expect(after.order).toBe(0); expect(after.angle).toBeLessThan(63);
  await expect(auto).toHaveAttribute('aria-pressed', 'false');
  // Held, the dial trims in for as long as it is held.
  await dial('trimIn').hover(); await page.mouse.down();
  await expect.poll(async () => (await trim()).angle, { timeout: 15000 }).toBeLessThan(-4);
  await page.mouse.up(); expect((await trim()).angle).toBeGreaterThan(-6.1);
  await expect(dial('trimOut').locator('.dial-figure')).toHaveText(/−[56]/);
  await page.keyboard.press('KeyO');
  await expect.poll(async () => (await trim()).auto).toBe(true);
  await expect.poll(async () => (await trim()).angle, { timeout: 15000 }).toBeLessThan(0);
  await expect(dial('trimOut').locator('.dial-figure')).toHaveText('−2');
  // The engines drawn on the boat stand at the same angle, and turn with the wheel.
  await page.keyboard.down('ArrowRight');
  await expect.poll(() => page.evaluate(() => Math.abs(SAILING_GAME.scene.craft.engines[0].steer.rotation.y) * 180 / Math.PI), { timeout: 15000 }).toBeGreaterThan(20);
  await page.keyboard.up('ArrowRight');
  expect(errors).toEqual([]);
});

test('+ and − trim, the picture shows it, and Vip lifts the engines out of the water and back', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page), angle = () => page.evaluate(() => SAILING_GAME.state.motor.trim * 180 / Math.PI);
  const dial = id => page.locator(`#gearDials [data-dial=${id}]`), popup = page.locator('.trim-popup');
  await page.keyboard.down('+');
  await expect.poll(angle, { timeout: 25000 }).toBeGreaterThan(8);
  await expect(popup).toBeVisible();
  await expect(popup.locator('small')).toContainText('Manuel');
  await page.keyboard.up('+');
  await page.keyboard.down('-');
  await expect.poll(angle, { timeout: 25000 }).toBeLessThan(-4);
  await page.keyboard.up('-');
  await dial('trimLift').click();
  await expect.poll(angle, { timeout: 30000 }).toBeGreaterThan(71);
  await expect(popup.locator('strong')).toHaveText('Vippet op');
  await expect(popup.locator('p')).toContainText('U sænker');
  await dial('trimLift').click();
  await expect.poll(angle, { timeout: 30000 }).toBeLessThan(0);
  expect(errors).toEqual([]);
});

test('U lifts the engines with one press after J has taken them down, also where they stop short of the picture', async ({ page }) => {
  test.setTimeout(90000);
  // The Daycruiser trims down to -5°, short of the -6° the picture is drawn to.
  const errors = await aboard(page, 'speedboat'), angle = () => page.evaluate(() => SAILING_GAME.state.motor.trim * 180 / Math.PI);
  await page.keyboard.press('KeyJ'); await expect.poll(angle, { timeout: 25000 }).toBeLessThan(-4.9);
  await page.waitForTimeout(1200);
  await page.keyboard.press('KeyU'); await expect.poll(angle, { timeout: 25000 }).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test('her parts can be pressed, and each card gives the orders of her own helm', async ({ page }) => {
  const errors = await aboard(page);
  const open = async part => {
    if (!await page.locator('#partMap').count()) await page.click('#partsButton');
    await page.locator('.part-label[data-part="' + part + '"]').click();
    return page.locator('.dock-fold');
  };
  await page.click('#partsButton');
  expect((await page.locator('.part-label').evaluateAll(all => all.map(e => e.dataset.part))).sort()).toEqual(['anchor', 'bridge', 'lights', 'moor', 'motor']);
  await open('motor');
  await expect(page.getByText('Drej på stedet', { exact: true })).toBeVisible();
  const spin = page.getByRole('button', { name: /^Styrbord/ }).last();
  await spin.hover(); await page.mouse.down();
  await expect.poll(async () => (await motor(page)).bow).toBe(1);
  await page.mouse.up();
  await expect.poll(async () => (await motor(page)).bow).toBe(0);
  await page.getByRole('button', { name: /^Op/ }).last().hover(); await page.mouse.down();
  await expect.poll(() => page.evaluate(() => SAILING_GAME.state.motor.trim), { timeout: 15000 }).toBeGreaterThan(.08);
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await open('lights');
  await page.getByRole('button', { name: /Tænd lanterner/ }).click();
  await expect.poll(async () => (await motor(page)).lights).toBe(true);
  // In open water there is nothing to make fast to, and she says so.
  await page.keyboard.press('Escape');
  await open('moor');
  await page.getByRole('button', { name: /^Fortøj/ }).last().click();
  expect(await page.evaluate(() => SAILING_GAME.state.gear?.berth?.phase ?? 'free')).toBe('free');
  expect(errors).toEqual([]);
});

test('she makes fast at a jetty, and power on the lines lets her go', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await aboard(page);
  const found = await page.evaluate(() => {
    const s = SAILING_GAME.state, port = SeaChart.ports.find(p => p.id === 'faaborg-havn');
    // Along the first quay in Faaborg where she can lie, a little off it.
    for (const e of SailingWorld.docksNear(port.ferryBerth.x, port.ferryBerth.y)) {
      const L = Math.sqrt(e.len2); if (L < 11) continue;
      for (const side of [-1, 1]) for (const off of [2, 2.8, 3.6]) {
        Object.assign(s, { x: e.x + e.dx / 2 - e.dy / L * side * off, y: e.y + e.dy / 2 + e.dx / L * side * off, theta: Math.atan2(e.dy, e.dx), vx: 0, vy: 0, omega: 0 });
        if (SailingWorld.heightAt(s.x, s.y) < -1.5 && SailingGear.available(s, SAILING_GAME.env, 'berth').ok) return true;
      }
    }
    return false;
  });
  expect(found).toBe(true);
  await page.keyboard.press('KeyH'); await page.keyboard.press('Digit4'); await page.keyboard.press('Escape');
  await expect(page.locator('#craftPanel [data-order="moor"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#craftPanel [data-order="moor"]')).toContainText('Kast los');
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(500); await page.keyboard.up('ArrowUp');
  await expect(page.locator('#craftPanel [data-order="moor"]')).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});

test('every camera keeps her in the picture at speed, and one stands at the wheel', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await aboard(page);
  const views = await page.evaluate(() => {
    const G = SAILING_GAME, w = G.scene, P = SailPhysics, T = THREE, out = [];
    window.requestAnimationFrame = () => 0; w.render = () => {};
    const env = { ...P.DEFAULT_ENV, boatId: 'rib', shelter: false, speed: 4, waveHeight: .2, gusts: 0, direction: 0 };
    const s = TackSimulation.createBoat('rib', { x: 0, y: -13000, theta: .4, vx: 20, vy: 8, sheet: .5, crewPose: 2 }, env);
    for (let mode = 0; mode < 5; mode++) {
      for (let i = 0; i < 90; i++) { TackSimulation.stepBoat(s, { steer: 0, trim: 0, motor: { throttle: 1, bow: 0 } }, env, 1 / 60); if (i % 3 === 2) w.update(s, env, { marks: [] }, 1 / 20, { quality: 'low', cameraMode: mode }); }
      const at = w.camera.position, boat = w.boatRoot.position, bow = w.hull.localToWorld(new T.Vector3(mode === 4 || mode === 2 ? 4 : 0, .8, 0)).project(w.camera);
      out.push({ mode, away: at.distanceTo(boat), above: at.y, x: bow.x, y: bow.y, z: bow.z });
    }
    return out;
  });
  for (const v of views) { expect(Math.abs(v.x), 'camera ' + v.mode).toBeLessThan(.7); expect(Math.abs(v.y), 'camera ' + v.mode).toBeLessThan(.95); expect(v.z).toBeLessThan(1); expect(v.above).toBeGreaterThan(.3); }
  expect(views[0].away).toBeGreaterThan(12); expect(views[0].away).toBeLessThan(26);
  expect(views[4].away).toBeLessThan(4);
  expect(errors).toEqual([]);
});

test('the sea is cut where her hull is, and nowhere outside it', async ({ page }) => {
  await aboard(page);
  const mask = await page.evaluate(() => {
    const w = SAILING_GAME.scene, u = w.waterUniforms, n = u.hullStationCount.value, form = u.hullForm.value.slice(0, n), rows = u.hullStations.value.slice(0, n);
    const cut = (x, r) => { let i = 1; while (i < n - 1 && x > rows[i].x) i++; const a = rows[i - 1], b = rows[i], t = (x - a.x) / (b.x - a.x), m = (p, q) => p + (q - p) * t;
      const deck = m(a.z, b.z), keel = m(a.w, b.w), full = m(form[i - 1].x, form[i].x), rise = m(form[i - 1].y, form[i].y);
      return { half: m(a.y, b.y), bottom: keel + (deck - keel) * ((1 - rise) * r ** full + rise * r) }; };
    const off = [];
    for (let x = -4; x < 4; x += .4) for (const r of [0, .3, .6, .9]) { const c = cut(x, r); off.push(Math.abs(c.bottom - SailingBoats.hullBottom('rib', x, r * c.half))); }
    return { rise: form.map(f => f.y), worst: Math.max(...off), mean: off.reduce((a, b) => a + b) / off.length };
  });
  for (const r of mask.rise) { expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(1); }
  expect(mask.mean).toBeLessThan(.08); expect(mask.worst).toBeLessThan(.30);
});

test('coming down on a wave she throws water out from her sides, and on flat water she does not', async ({ page }) => {
  const errors = await aboard(page);
  const thrown = await page.evaluate(() => {
    const G = SAILING_GAME, P = SailPhysics, S = TackSimulation, view = G.scene, found = {};
    window.requestAnimationFrame = () => 0;
    for (const [id, waveHeight, haste] of [...['rib', 'jetski', 'mahogni'].flatMap(id => [[id, 0, 1], [id, .7, 1]]), ['rib', .7, 1.6]]) {
      const env = { ...P.DEFAULT_ENV, ...G.env, boatId: id, shelter: false, speed: waveHeight ? 8 : 2, waveHeight, chop: waveHeight ? .35 : 0, gusts: 0, direction: 0 };
      delete env.waves;
      const s = S.createBoat(id, { x: 0, y: -13000, theta: .6, vx: 9.5 * haste, vy: 6.5 * haste, crewPose: 2 }, env);
      // Only the hull and the sea: the sheets are asked for without a picture.
      const water = new TackFastWater({ P, model: { id, jet: id === 'jetski', shafts: id === 'mahogni' }, halfBeamAt: x => view.halfBeamAt(x), spraySheet: { along: () => 0 } });
      let burst = 0, out = 0, up = 0, hits = 0;
      for (let i = 0; i < 1500; i++) {
        S.stepBoat(s, { steer: 0, steerDigital: false, trim: 0, crewPose: 2, difficulty: 'easy', motor: { throttle: haste > 1 ? .85 : .5 } }, env, 1 / 60);
        if (i < 420 || i % 2) continue;
        const a = P.axes(s.theta), V = s.vx * a.fx + s.vy * a.fy;
        for (const side of water.edges(water.scene, s, env, V, 12)) for (const p of side) if (p?.burst > burst || p?.burst > .5) {
          burst = Math.max(burst, p.burst); hits++;
          out = Math.max(out, Math.abs((p.vx - s.vx * .16) * a.rx + (p.vy - s.vy * .16) * a.ry)); up = Math.max(up, p.vh);
        }
      }
      found[id + (haste > 1 ? ' hard' : waveHeight ? ' sea' : ' flat')] = { burst, out, up, hits };
    }
    return found;
  });
  for (const id of ['rib', 'jetski', 'mahogni']) {
    expect(thrown[id + ' flat'].burst, id).toBeLessThan(.05);
    const sea = thrown[id + ' sea'];
    expect(sea.burst, id).toBeGreaterThan(.8);
    // Out to the side, a good deal faster than up.
    expect(sea.out, id).toBeGreaterThan(4);
    expect(sea.up, id).toBeLessThan(.6 * sea.out);
    expect(sea.up, id).toBeLessThan(6.5);
  }
  // The tube holds down what a small wave sends up, but a hard slam throws a sheet
  // as high as her crew: 4.4 m/s is a metre up from the side of the tube.
  expect(thrown['rib hard'].up).toBeGreaterThan(4.4);
  expect(errors).toEqual([]);
});

test('the engines sound at the pitch of their revolutions, and are still when the game is', async ({ page }) => {
  await aboard(page);
  const heard = await page.evaluate(async () => {
    await TackEngineVoice.ready(new OfflineAudioContext(1, 1, 22050), 'rib');
    const listen = async (rpm, load, volume) => {
      const rate = 22050, ctx = new OfflineAudioContext(1, rate * 2, rate), voice = TackOutboardAudio.create(ctx, ctx.destination);
      const state = t => ({ boatId: 'rib', time: t, vx: 0, vy: 0, motor: { engines: [0, 1].map(() => ({ rpm, load, wet: 1, gear: 1 })), slam: 0, wetArea: 4, horn: 0 } });
      for (let t = .01; t < 2; t += .1) ctx.suspend(t).then(() => { voice.update(state(t), volume); ctx.resume(); });
      const d = (await ctx.startRendering()).getChannelData(0).slice(rate);
      const power = f => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const q = 2 * Math.PI * f * i / rate; a += d[i] * Math.cos(q); b += d[i] * Math.sin(q); } return Math.hypot(a, b) / d.length; };
      // The strongest tone near the firing frequency: a V8 fires four times a turn.
      const fire = rpm / 60 * 4; let best = 0, at = 0;
      for (let f = fire * .7; f < fire * 1.3; f += .5) { const p = power(f); if (p > best) { best = p; at = f; } }
      return { rms: Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length), pitch: at / fire };
    };
    return { idle: await listen(700, .08, .7), full: await listen(6000, 1, .7), off: await listen(6000, 1, 0) };
  });
  expect(heard.idle.pitch).toBeCloseTo(1, 1); expect(heard.full.pitch).toBeCloseTo(1, 1);
  expect(heard.full.rms).toBeGreaterThan(heard.idle.rms * 1.5);
  expect(heard.full.rms).toBeLessThan(.45);
  expect(heard.off.rms).toBe(0);
});

test('another player sees her sail, with her helmsman, her lights and a wake at any distance', async ({ browser }) => {
  test.setTimeout(90000);
  // The public set-up: the host's own browser sails every boat, in a worker.
  const live = String(Number(PORT) - 1000), service = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: live, TACK_LIVE_AUTHORITY: 'browser' }, stdio: ['ignore', 'pipe', 'inherit'] });
  const contexts = [], errors = [];
  try {
    await new Promise((resolve, reject) => { service.stdout.once('data', resolve); service.once('error', reject); });
    let code;
    for (const boat of ['rib', 'laser']) {
      const context = await browser.newContext({ viewport: { width: 900, height: 600 } }), page = await context.newPage();
      contexts.push(context); page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(url => { window.FRI_VIND_REALTIME_URL = url; }, 'ws://127.0.0.1:' + live);
      await page.goto('http://127.0.0.1:' + PORT);
      await page.waitForFunction(() => window.SAILING_GAME);
      await page.evaluate(id => { document.querySelector('#boatPicker [data-boat="'+id+'"]').click(); }, boat);
      await page.click('#introLobby');
      await page.fill('#lobbyName', boat);
      if (code) { await page.click('#lobbyTabJoin');await page.fill('#lobbyCodeInput', code); await page.click('#lobbyJoin'); } else await page.click('#lobbyCreate');
      await expect(page.locator('#lobbyRoom')).toBeVisible();
      code ??= await page.locator('#lobbyCode').innerText();
    }
    const [host, guest] = contexts.map(c => c.pages()[0]);
    await host.click('#lobbySail');
    for (const page of [host, guest]) await page.waitForFunction(() => FriVindLobby.fleet.actors.size === 1, null, { timeout: 15000 });
    await host.bringToFront();
    await host.keyboard.press('KeyL');
    await host.keyboard.down('ArrowUp');
    await guest.waitForFunction(() => { const b = [...FriVindLobby.fleet.boats.values()][0]; return b.boatId === 'rib' && b.motor?.engines?.every(e => e.rpm > 2500) && Math.hypot(b.vx, b.vy) > 4; }, null, { timeout: 30000 });
    await host.keyboard.up('ArrowUp');
    await guest.bringToFront();
    await expect.poll(() => guest.evaluate(() => {
      const actor = [...FriVindLobby.fleet.actors.values()][0];
      return { craft: !!actor.craft, crew: !!actor.craft?.person, lit: actor.craft?.lamps.every(l => l.visible) };
    }), { timeout: 10000 }).toMatchObject({ craft: true, crew: true, lit: true });
    // Beyond the picture of the foam near the guest, the wake is a ribbon.
    await guest.waitForFunction(() => {
      const scene = SAILING_GAME.scene, actor = [...FriVindLobby.fleet.actors.values()][0], fx = [...scene.hullWater.actors.values()].find(a => a.actor === actor);
      if (!fx) return false;
      const own = SAILING_GAME.state, far = Math.hypot(fx.x - own.x, fx.y - own.y) > 45, track = fx.tracks.sternPort || [];
      return far && !scene.foamMap.covers(actor) && track.length > 6 && track[0].strength > .5 && track[0].hollow < 3 && scene.fleetWakeMesh.geometry.drawRange.count > 100;
    }, null, { timeout: 30000 });
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(contexts.map(c => c.close()));
    service.kill();
  }
});
