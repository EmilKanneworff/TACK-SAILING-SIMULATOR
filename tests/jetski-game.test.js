// Jetski 320 in the game itself: the picker, the trigger, the brake, leaning,
// the cameras, the rider who falls off, and the sound.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34700 + Number(process.env.TEST_PARALLEL_INDEX || 0));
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
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="jetski"]').click(); });
  await page.click('#startButton');
  await page.evaluate(() => { const s = SAILING_GAME.state; s.x = 0; s.y = -13000; });
  await page.waitForFunction(() => SAILING_GAME.state.motor?.rider);
  return errors;
}
const motor = page => page.evaluate(() => {
  const s = SAILING_GAME.state, m = s.motor;
  return { order: m.order, bucket: m.bucket, rpm: m.engines[0].rpm, trim: m.trim * 180 / Math.PI, auto: m.trimAuto, on: m.rider.on, z: m.rider.z, knots: Math.hypot(s.vx, s.vy) * 1.944 };
});
const wait = { timeout: 30000 };

test('the picker shows Jetski 320, and she has her own bar and help', async ({ page }) => {
  const errors = await aboard(page);
  await page.keyboard.press('KeyB');
  const card = page.locator('[data-boat="jetski"]');
  await expect(card).toContainText('Jetski 320');
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  // The card's picture: loaded, in the card's 1.6 : 1, and sharp enough. The
  // renders are redone now and then (806 wide since 31 Dec), so not one width.
  const [width, height] = await card.locator('img').evaluate(img => img.decode().then(() => [img.naturalWidth, img.naturalHeight]));
  expect(width).toBeGreaterThanOrEqual(800);
  expect(width / height).toBeCloseTo(1.6, 1);
  await page.click('[data-close="boatPicker"]');
  await expect(page.locator('#gearDials .dial-name')).toHaveText(['Læn', 'Læn', 'Nøglen', 'Ned', 'Op', 'Helt op', 'Auto', 'Trosser', 'Brems', 'Anker', 'Fra land', 'Vandsport', 'Detaljer']);
  await expect(page.locator('#craftPanel [data-press="KeyQ"]')).toContainText('Læn dig');
  for (const other of ['#bridgePanel', '#enginePanel', '#sheetControl']) await expect(page.locator(other)).toBeHidden();
  await page.keyboard.press('?');
  await expect(page.locator('.craft-help h2')).toHaveText('Gas. Styr. Læn dig ind.');
  await page.click('[data-close="help"]');
  expect(errors).toEqual([]);
});

test('the trigger springs back, can be held, and the bucket stops her', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page);
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await motor(page)).order, wait).toBeGreaterThan(.9);
  await expect.poll(async () => (await motor(page)).knots, wait).toBeGreaterThan(15);
  await page.keyboard.up('ArrowUp');
  await expect.poll(async () => (await motor(page)).order, wait).toBe(0);
  // Held where it is with N, and let go by the next press of an arrow.
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(400); await page.keyboard.press('KeyN'); await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(500);
  expect((await motor(page)).order).toBeGreaterThan(.1);
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await motor(page)).order, wait).toBe(0);
  await page.keyboard.press('KeyX');
  await expect.poll(async () => (await motor(page)).bucket, wait).toBeLessThan(-.5);
  await expect.poll(async () => (await motor(page)).knots, wait).toBeLessThan(2);
  expect(errors).toEqual([]);
});

test('the rider leans with Q and E, and Shift trims the nozzle', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await aboard(page);
  for (const [key, way] of [['KeyQ', -1], ['KeyE', 1]]) {
    await page.keyboard.down(key);
    await expect.poll(async () => (await motor(page)).z * way, wait).toBeGreaterThan(.08);
    await page.keyboard.up(key);
  }
  await page.keyboard.down('Shift'); await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await motor(page)).trim, wait).toBeGreaterThan(6);
  await page.keyboard.up('ArrowUp'); await page.keyboard.up('Shift');
  const after = await motor(page);
  expect(after.auto).toBe(false); expect(after.order).toBe(0); expect(after.trim).toBeLessThan(12.1);
  await page.keyboard.press('KeyO');
  await expect.poll(async () => (await motor(page)).auto, wait).toBe(true);
  expect(errors).toEqual([]);
});

test('every camera keeps her in the picture at speed, in a turn and when she is upside down', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page);
  const views = await page.evaluate(() => {
    const G = SAILING_GAME, w = G.scene, P = SailPhysics, T = THREE, out = [];
    window.requestAnimationFrame = () => 0; w.render = () => {};
    const env = { ...P.DEFAULT_ENV, boatId: 'jetski', shelter: false, speed: 4, waveHeight: .2, gusts: 0, direction: 0, difficulty: 'easy' };
    for (const [what, init, control] of [['speed', { vx: 24, heave: .2 }, { throttle: 1 }], ['turn', { vx: 18, heave: .2 }, { throttle: 1, steer: 1 }], ['over', { heel: 1.75 }, { throttle: 0 }]]) for (let mode = 0; mode < 5; mode++) {
      const s = TackSimulation.createBoat('jetski', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0, sheet: .5, crewPose: 2, ...init }, env);
      w.lastTime = -1; w.craft.eye = w.craft.gaze = null;
      for (let i = 0; i < 90; i++) { TackSimulation.stepBoat(s, { steer: control.steer || 0, trim: 0, difficulty: 'easy', motor: { throttle: control.throttle, bow: 0 } }, env, 1 / 60); if (i % 3 === 2) w.update(s, env, { marks: [] }, 1 / 20, { quality: 'low', cameraMode: mode }); }
      const near = mode === 4 || mode === 2, bow = w.hull.localToWorld(new T.Vector3(what !== 'over' && near ? 1.6 : 0, .4, 0)).project(w.camera), up = new T.Vector3(0, 1, 0).applyQuaternion(w.camera.quaternion);
      out.push({ what, mode, away: w.camera.position.distanceTo(w.boatRoot.position), above: w.camera.position.y, x: bow.x, y: bow.y, z: bow.z, tilt: Math.acos(Math.min(1, up.y)) * 57.3 });
    }
    return out;
  });
  for (const v of views) {
    const name = v.what + ', camera ' + v.mode;
    expect(v.above, name).toBeGreaterThan(.1);
    if (v.what === 'over' && v.mode === 4) { expect(v.tilt, name).toBeLessThan(35); continue; }
    expect(Math.abs(v.x), name).toBeLessThan(.85); expect(Math.abs(v.y), name).toBeLessThan(1); expect(v.z, name).toBeLessThan(1);
  }
  const chase = views.find(v => v.what === 'speed' && v.mode === 0);
  expect(chase.away).toBeGreaterThan(5); expect(chase.away).toBeLessThan(14);
  expect(errors).toEqual([]);
});

test('she sounds like a jet: a high four-stroke note that races when the pump draws air', async ({ page }) => {
  await aboard(page);
  const heard = await page.evaluate(async () => {
    await TackEngineVoice.ready(new OfflineAudioContext(1, 1, 22050), 'jet');
    const listen = async (rpm, load, volume, wet = 1) => {
      const rate = 22050, ctx = new OfflineAudioContext(1, rate * 2, rate), voice = TackOutboardAudio.create(ctx, ctx.destination);
      const state = t => ({ boatId: 'jetski', time: t, vx: 0, vy: 0, motor: { engines: [{ rpm, load, wet, gear: 1 }], slam: 0, wetArea: 1, horn: 0 } });
      for (let t = .01; t < 2; t += .1) ctx.suspend(t).then(() => { voice.update(state(t), volume); ctx.resume(); });
      const d = (await ctx.startRendering()).getChannelData(0).slice(rate);
      return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
    };
    return { idle: await listen(1600, .08, .7), full: await listen(8000, 1, .7), off: await listen(8000, 1, 0) };
  });
  expect(heard.idle).toBeGreaterThan(.002);
  expect(heard.full).toBeGreaterThan(heard.idle * 1.5);
  expect(heard.full).toBeLessThan(.45);
  expect(heard.off).toBe(0);
});
