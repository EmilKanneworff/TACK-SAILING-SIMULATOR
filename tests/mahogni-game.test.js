// Mahogni V12 in the game itself: the picker, her helm without trim, the turn on
// the spot, her parts, the cameras, her fenders and the sound of two engines.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34800 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function aboard(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME, null, { timeout: 60000 });
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="mahogni"]').click(); });
  await page.click('#startButton');
  await page.evaluate(() => { const s = SAILING_GAME.state; s.x = 0; s.y = -13000; });
  await page.waitForFunction(() => SAILING_GAME.state.motor?.engines);
  return errors;
}
const motor = page => page.evaluate(() => {
  const s = SAILING_GAME.state, m = s.motor;
  return { order: m.order, bow: m.bow, gears: m.engines.map(e => e.gear), rpm: Math.min(...m.engines.map(e => e.rpm)), knots: Math.hypot(s.vx, s.vy) * 1.944, theta: s.theta };
});
const wait = { timeout: 30000 };

test('the picker shows Mahogni V12, and she has her own help and no trim', async ({ page }) => {
  const errors = await aboard(page);
  await page.keyboard.press('KeyB');
  const card = page.locator('[data-boat="mahogni"]');
  await expect(card).toContainText('Mahogni V12');
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  // The card's picture: loaded, in the card's 1.6 : 1, and sharp enough. The
  // renders are redone now and then (806 wide since 31 Dec), so not one width.
  const [width, height] = await card.locator('img').evaluate(img => img.decode().then(() => [img.naturalWidth, img.naturalHeight]));
  expect(width).toBeGreaterThanOrEqual(800);
  expect(width / height).toBeCloseTo(1.6, 1);
  await page.click('[data-close="boatPicker"]');
  await expect(page.locator('#gearDials [data-dial=turnPort]')).toBeVisible();
  await expect(page.locator('#gearDials [data-dial=trimOut]')).toHaveCount(0);
  for (const other of ['#bridgePanel', '#enginePanel', '#sheetControl']) await expect(page.locator(other)).toBeHidden();
  await page.keyboard.press('?');
  await expect(page.locator('.craft-help h2')).toHaveText('To motorer. To ror. Rolig hånd.');
  await page.click('[data-close="help"]');
  // The RIB gets her trim back.
  await page.evaluate(() => document.querySelector('[data-boat="rib"]').click());
  await expect(page.locator('#gearDials [data-dial=trimOut]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('lever, neutral, brake and the turn on the spot work from the keys', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(900); await page.keyboard.up('ArrowUp');
  await expect.poll(async () => (await motor(page)).rpm, wait).toBeGreaterThan(1500);
  expect((await motor(page)).gears).toEqual([1, 1]);
  await page.keyboard.press('KeyN');
  await expect.poll(async () => (await motor(page)).order, wait).toBe(0);
  // Shift belongs to the trim on other boats. Here the lever just answers.
  await page.keyboard.down('Shift'); await page.keyboard.down('ArrowUp'); await page.waitForTimeout(300); await page.keyboard.up('ArrowUp'); await page.keyboard.up('Shift');
  await expect.poll(async () => (await motor(page)).order, wait).toBeGreaterThan(.05);
  await page.keyboard.press('KeyN');
  await expect.poll(async () => (await motor(page)).order, wait).toBe(0);
  await page.evaluate(() => { const s = SAILING_GAME.state; s.vx = s.vy = 0; });
  const from = (await motor(page)).theta;
  await page.keyboard.down('KeyQ');
  await expect.poll(async () => (await motor(page)).gears, wait).toEqual([-1, 1]);
  await page.waitForTimeout(2500);
  await page.keyboard.up('KeyQ');
  expect((await motor(page)).theta - from).toBeGreaterThan(.05);
  await expect.poll(async () => (await motor(page)).bow, wait).toBe(0);
  // With the wheel over and no way on, she is told to use the engines.
  await page.evaluate(() => { const s = SAILING_GAME.state; s.vx = s.vy = 0; });
  await page.keyboard.down('ArrowRight');
  await expect(page.getByText('Rorene virker ikke endnu')).toBeVisible(wait);
  await page.keyboard.up('ArrowRight');
  expect(errors).toEqual([]);
});

test('her parts can be pressed, and her fenders go over the side', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await aboard(page);
  await page.click('#partsButton');
  const parts = await page.locator('.part-label').evaluateAll(all => all.map(e => e.dataset.part));
  for (const part of ['anchor', 'bridge', 'moor', 'motor']) expect(parts).toContain(part);
  await page.locator('.part-label[data-part="motor"]').click();
  await expect(page.getByText('Drej på stedet', { exact: true })).toBeVisible();
  await expect(page.getByText('Trim', { exact: true })).toBeHidden();
  const spin = page.getByRole('button', { name: /^Styrbord/ }).last();
  await spin.hover(); await page.mouse.down();
  await expect.poll(async () => (await motor(page)).bow, wait).toBe(1);
  await page.mouse.up();
  await page.keyboard.press('Escape');
  // Fenders are in the harbour group; the pages are turned until they show.
  await page.keyboard.press('KeyH');
  for (let i = 0; i < 4; i++) {
    const key = await page.evaluate(() => TackKeyGroups.now.current().keys.find(k => k[1] === 'Fendere')?.[0]);
    if (key) { await page.keyboard.press('Digit' + key); break; }
    await page.keyboard.press('KeyH');
  }
  await expect.poll(() => page.evaluate(() => SAILING_GAME.state.gear?.fenders ?? 0), wait).toBeGreaterThan(.95);
  const hung = await page.evaluate(() => {
    const w = SAILING_GAME.scene, mesh = w.hull.getObjectByName('fenders'), box = new THREE.Box3(), m = new THREE.Matrix4(), out = [];
    for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); const p = new THREE.Vector3().setFromMatrixPosition(m); out.push({ y: p.y, z: Math.abs(p.z) }); }
    return { visible: mesh.visible, out };
  });
  expect(hung.visible).toBe(true); expect(hung.out).toHaveLength(6);
  for (const p of hung.out) { expect(p.y).toBeGreaterThan(.0); expect(p.y).toBeLessThan(.65); expect(p.z).toBeGreaterThan(1.05); expect(p.z).toBeLessThan(1.5); }
  expect(errors).toEqual([]);
});

test('every camera keeps her in the picture at rest, at speed and in a turn', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page);
  const views = await page.evaluate(() => {
    const G = SAILING_GAME, w = G.scene, P = SailPhysics, T = THREE, out = [];
    window.requestAnimationFrame = () => 0; w.render = () => {};
    const env = { ...P.DEFAULT_ENV, boatId: 'mahogni', shelter: false, speed: 4, waveHeight: .2, gusts: 0, direction: 0, difficulty: 'easy' };
    for (const [what, init, control] of [['rest', {}, { throttle: 0 }], ['speed', { vx: 18, heave: .2, pitch: .05 }, { throttle: 1 }], ['turn', { vx: 15, heave: .2, pitch: .05 }, { throttle: .8, steer: 1 }]]) for (let mode = 0; mode < 5; mode++) {
      const s = TackSimulation.createBoat('mahogni', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0, sheet: .5, crewPose: 2, ...init }, env);
      w.lastTime = -1; w.craft.eye = w.craft.gaze = null; w.cameraMode = mode;
      for (let i = 0; i < 90; i++) { TackSimulation.stepBoat(s, { steer: control.steer || 0, trim: 0, difficulty: 'easy', motor: { throttle: control.throttle, bow: 0 } }, env, 1 / 60); if (i % 3 === 2) w.update(s, env, { marks: [] }, 1 / 20); }
      w.camera.updateMatrixWorld(); w.hull.updateWorldMatrix(true, true);
      const near = mode === 4 || mode === 2, bow = w.hull.localToWorld(new T.Vector3(near ? 3.6 : 0, near ? .9 : .4, 0)).project(w.camera);
      out.push({ what, mode, away: w.camera.position.distanceTo(w.boatRoot.position), above: w.camera.position.y, x: bow.x, y: bow.y, z: bow.z });
    }
    return out;
  });
  for (const v of views) {
    const name = v.what + ', camera ' + v.mode;
    expect(v.above, name).toBeGreaterThan(.1);
    expect(Math.abs(v.x), name).toBeLessThan(.9); expect(Math.abs(v.y), name).toBeLessThan(1); expect(v.z, name).toBeLessThan(1);
  }
  const chase = views.find(v => v.what === 'speed' && v.mode === 0);
  expect(chase.away).toBeGreaterThan(9); expect(chase.away).toBeLessThan(24);
  expect(errors).toEqual([]);
});

test('she sounds like two engines: deep at idle, brighter under load, and silent when off', async ({ page }) => {
  await aboard(page);
  const heard = await page.evaluate(async () => {
    await TackEngineVoice.ready(new OfflineAudioContext(1, 1, 22050), 'riva');
    const listen = async (rpm, load, volume) => {
      const rate = 22050, ctx = new OfflineAudioContext(1, rate * 2, rate), voice = TackOutboardAudio.create(ctx, ctx.destination);
      const state = t => ({ boatId: 'mahogni', time: t, vx: 0, vy: 0, motor: { engines: [0, 1].map(i => ({ rpm: rpm * (1 + i * .006), load, wet: 1, gear: 1 })), slam: 0, wetArea: 8, horn: 0 } });
      for (let t = .01; t < 2; t += .1) ctx.suspend(t).then(() => { voice.update(state(t), volume); ctx.resume(); });
      const d = (await ctx.startRendering()).getChannelData(0).slice(rate);
      const rms = a => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
      // The share of the sound below about 250 Hz.
      let low = 0; const deep = d.map(v => low += .069 * (v - low));
      return { loud: rms(d), deep: rms(deep) / (rms(d) || 1) };
    };
    return { idle: await listen(650, .06, .7), easy: await listen(3800, .2, .7), hard: await listen(3800, 1, .7), full: await listen(4700, 1, .7), off: await listen(4700, 1, 0) };
  });
  expect(heard.idle.loud).toBeGreaterThan(.004);
  expect(heard.idle.deep).toBeGreaterThan(.75);
  // The owner asked for old, big engines that stay deep (26 December): she still
  // brightens under load, but keeps much of her weight at full revs.
  expect(heard.full.deep).toBeLessThan(heard.idle.deep - .15);
  // Deeper again on 28 December: at full revs the weight is meant to be low.
  expect(heard.full.deep).toBeLessThan(.86);
  expect(heard.hard.loud).toBeGreaterThan(heard.easy.loud * 1.15);
  expect(heard.full.loud).toBeGreaterThan(heard.idle.loud * 1.3);
  // The owner asked her to roar and be louder at high revs (29 December).
  expect(heard.full.loud).toBeLessThan(.7);
  expect(heard.off.loud).toBe(0);
});

test('her engines fire at the revs on the panel, also in the voice worked out from the firings', async ({ page }) => {
  await aboard(page);
  const heard = await page.evaluate(async () => {
    const V = TackEngineVoice, set = V.loopsOf(new OfflineAudioContext(1, 1, 22050), 'riva');
    await set.recorded;
    // There are no files for this voice: nothing of anybody else's is in it.
    const real = set.real;
    // The strongest tone near the firing tone: revs / 15 for the V8 at idle,
    // revs / 10 for the V12 above it.
    const listen = async rpm => {
      const rate = 22050, ctx = new OfflineAudioContext(1, rate * 4, rate), voice = new V.EngineVoice(ctx, ctx.destination, 'riva', 0);
      for (let t = .01; t < 4; t += .1) ctx.suspend(t).then(() => { voice.update({ rpm, load: .5 }, t); ctx.resume(); });
      const d = (await ctx.startRendering()).getChannelData(0).slice(rate), fire = rpm / (rpm > 1500 ? 10 : 15); let best = 0, at = 0;
      for (let f = fire * .85; f < fire * 1.15; f += fire / 400) { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const q = 2 * Math.PI * f * i / rate, w = .5 - .5 * Math.cos(2 * Math.PI * i / d.length); a += w * d[i] * Math.cos(q); b += w * d[i] * Math.sin(q); } const p = Math.hypot(a, b); if (p > best) { best = p; at = f; } }
      return at / fire;
    };
    const out = { real, made: [] };
    for (const rpm of [650, 1250, 2400, 4800]) out.made.push(await listen(rpm));
    return out;
  });
  expect(heard.real).toBe(false);
  for (const ratio of heard.made) expect(Math.abs(ratio - 1)).toBeLessThan(.006);
});
