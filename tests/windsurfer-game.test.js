'use strict';
// The windsurfer in the game itself: the picker, the choice of sail and foil,
// the boom from the keys, a fall and its water start, the cameras and the sound.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34900 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function open(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME, null, { timeout: 60000 });
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="windsurfer"]').click(); });
  return errors;
}
async function aboard(page) {
  const errors = await open(page);
  await page.click('#startButton');
  // Open water, across the wind.
  await page.evaluate(() => { const s = SAILING_GAME.state; s.x = 0; s.y = -13000; });
  await page.waitForFunction(() => SAILING_GAME.state.motor?.rig && SAILING_GAME.state.wind);
  return errors;
}
const rig = page => page.evaluate(() => {
  const s = SAILING_GAME.state, m = s.motor;
  return { sail: m.sail, foil: m.foil, act: m.act, order: m.order, pump: m.pump, boom: Math.abs(m.rig.sheet) * 57.3, rudder: s.rudder, knots: Math.hypot(s.vx, s.vy) * 1.944, theta: s.theta };
});
const wait = { timeout: 30000 };

test('the start page lets her take a sail and a foil, and the game remembers them', async ({ page }) => {
  const errors = await open(page), row = page.locator('.intro-surf');
  await expect(row).toBeVisible();
  await expect(page.locator('#introSail')).toHaveValue('8'); await expect(page.locator('#introFoil')).toHaveValue('fin');
  expect(await page.locator('#introSail option').allTextContents()).toEqual(['4 m²', '5 m²', '6 m²', '7 m²', '8 m²', '9 m²']);
  await page.selectOption('#introSail', '5'); await page.selectOption('#introFoil', 'foil');
  await expect(row.locator('small')).toContainText('5 m² passer til cirka 11 m/s');
  await page.click('#startButton');
  // The rig is there from the first step of the game, not from the click.
  await page.waitForFunction(() => SAILING_GAME.state.motor, null, wait);
  await expect.poll(async () => { const r = await rig(page); return [r.sail, r.foil]; }, wait).toEqual([5, true]);
  await page.reload();
  await page.waitForFunction(() => window.SAILING_GAME, null, { timeout: 60000 });
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="windsurfer"]').click(); });
  await expect(page.locator('#introSail')).toHaveValue('5'); await expect(page.locator('#introFoil')).toHaveValue('foil');
  // No other craft shows the row.
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="laser"]').click(); });
  await expect(row).toBeHidden();
  expect(errors).toEqual([]);
});

test('the picker shows the windsurfer, and she has her own dock and help', async ({ page }) => {
  const errors = await aboard(page);
  await page.keyboard.press('KeyB');
  const card = page.locator('[data-boat="windsurfer"]');
  await expect(card).toContainText('Windsurfer'); await expect(card).toHaveAttribute('aria-pressed', 'true');
  // The card's picture: loaded, in the card's 1.6 : 1, and sharp enough. The
  // renders are redone now and then (806 wide since 31 Dec), so not one width.
  const [width, height] = await card.locator('img').evaluate(img => img.decode().then(() => [img.naturalWidth, img.naturalHeight]));
  expect(width).toBeGreaterThanOrEqual(800);
  expect(width / height).toBeCloseTo(1.6, 1);
  await page.click('[data-close="boatPicker"]');
  // Her own two choices are dials, and the size of the sail opens a card.
  await expect(page.locator('#gearDials .dial-name')).toHaveText(['Læn', 'Læn', 'Slip', 'Sejl', 'Finne', 'Pump', 'Detaljer']);
  for (const other of ['.trim-control', '#bridgePanel', '#enginePanel', '#sheetControl']) await expect(page.locator(other)).toBeHidden();
  await page.keyboard.press('?');
  await expect(page.locator('.craft-help h2')).toHaveText('Sejl. Finne. Balance.');
  await page.click('[data-close="help"]');
  // The RIB has no sail to choose.
  await page.evaluate(() => document.querySelector('[data-boat="rib"]').click());
  await expect(page.locator('#gearDials [data-dial=kit]')).toHaveCount(0);
  await expect(page.locator('#gearDials [data-dial=trimOut]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the keys move the boom, pump, steer and let go', async ({ page }) => {
  test.setTimeout(150000);
  const errors = await aboard(page);
  await page.keyboard.press('KeyX');
  await expect.poll(async () => (await rig(page)).order, wait).toBe(0);
  await expect.poll(() => page.evaluate(() => SAILING_GAME.state.motor.rig.luff), wait).toBeGreaterThan(.8);
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await rig(page)).order, wait).toBeGreaterThan(.3);
  await page.keyboard.up('ArrowUp');
  // The boom stays where it was left. The steering springs back.
  const kept = (await rig(page)).order; await page.waitForTimeout(500); expect((await rig(page)).order).toBeCloseTo(kept, 1);
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => Math.abs((await rig(page)).rudder), wait).toBeGreaterThan(.1);
  await page.keyboard.up('ArrowRight');
  await expect.poll(async () => Math.abs((await rig(page)).rudder), wait).toBeLessThan(.02);
  await page.keyboard.down('KeyT');
  await expect.poll(async () => (await rig(page)).pump, wait).toBeGreaterThan(.5);
  await page.keyboard.up('KeyT');
  await expect.poll(async () => (await rig(page)).pump, wait).toBeLessThan(.1);
  expect(errors).toEqual([]);
});

test('space pumps, E leans, and on Svær Shift with the arrows lifts and lowers the foil, while W and S stay the sail', async ({ page }) => {
  test.setTimeout(150000);
  const errors = await aboard(page), look = () => page.evaluate(() => { const m = SAILING_GAME.state.motor; return { pump: m.pump, bow: m.bow, ride: m.ride, order: m.order, foil: m.foil }; });
  await page.keyboard.down('Space');
  await expect.poll(async () => (await look()).pump, wait).toBeGreaterThan(.5);
  await expect(page.locator('#pauseBadge')).toBeHidden(); await page.keyboard.up('Space');
  await expect.poll(async () => (await look()).pump, wait).toBeLessThan(.1);
  // P pauses here, and space lets the game go on.
  await page.keyboard.press('KeyP'); await expect(page.locator('#pauseBadge')).toBeVisible();
  await page.keyboard.press('Space'); await expect(page.locator('#pauseBadge')).toBeHidden();
  await page.keyboard.down('KeyE'); await expect.poll(async () => (await look()).bow, wait).toBe(1); await page.keyboard.up('KeyE');
  await page.evaluate(() => { const s = SAILING_GAME.state; s.vx = s.vy = 0; const pick = document.getElementById('difficulty'); pick.value = 'hard'; pick.onchange(); });
  for (const key of ['KeyF', 'KeyF', 'Digit4', 'Escape']) await page.keyboard.press(key);
  await expect.poll(async () => (await look()).foil, wait).toBe(true);
  await page.keyboard.press('ArrowUp'); const before = await look();
  await page.keyboard.down('Shift'); await page.keyboard.down('ArrowUp'); await expect.poll(async () => (await look()).ride, wait).toBeGreaterThan(.9); await page.keyboard.up('ArrowUp');
  // It is his feet, and not the sail.
  expect((await look()).order).toBeCloseTo(before.order, 1);
  await page.keyboard.down('ArrowDown'); await expect.poll(async () => (await look()).ride, wait).toBeLessThan(.1); await page.keyboard.up('ArrowDown'); await page.keyboard.up('Shift');
  // W and S are the sail, on the foil as well.
  await page.keyboard.down('KeyS'); await expect.poll(async () => (await look()).order, wait).toBeLessThan(before.order - .2); await page.keyboard.up('KeyS');
  const eased = (await look()).order;
  await page.keyboard.down('KeyW'); await expect.poll(async () => (await look()).order, wait).toBeGreaterThan(eased + .2); await page.keyboard.up('KeyW');
  expect(errors).toEqual([]);
});

test('sail and foil are changed lying still, and not at speed', async ({ page }) => {
  test.setTimeout(150000);
  const errors = await aboard(page), still = moving => page.evaluate(v => { const s = SAILING_GAME.state; s.vx = v * Math.cos(s.theta); s.vy = v * Math.sin(s.theta); }, moving);
  await page.keyboard.press('KeyX'); await still(0);
  for (const key of ['KeyF', 'Digit6']) await page.keyboard.press(key);
  await expect.poll(async () => (await rig(page)).sail, wait).toBe(6);
  await still(0); for (const key of ['KeyF', 'Digit4']) await page.keyboard.press(key);
  await expect.poll(async () => (await rig(page)).foil, wait).toBe(true);
  // The model follows: another sail, and the wing under the board.
  const built = () => page.evaluate(() => { const box = new THREE.Box3().setFromObject(SAILING_GAME.scene.hull); return { low: box.min.y, high: box.max.y }; });
  await expect.poll(async () => (await built()).low, wait).toBeLessThan(-.7);
  await still(8); for (const key of ['Escape', 'KeyF', 'Digit9']) await page.keyboard.press(key); await page.waitForTimeout(600);
  expect((await rig(page)).sail).toBe(6);
  await expect(page.getByText('lig stille for at skifte').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('he falls in, says so, and is lifted up again by the wind', async ({ page }) => {
  test.setTimeout(150000);
  const errors = await aboard(page);
  await page.evaluate(() => { SAILING_GAME.state.heel = 1.35; });
  await expect.poll(async () => (await rig(page)).act, wait).toMatch(/fall|swim|climb/);
  await expect(page.getByText('gør klar til at komme op igen').first()).toBeVisible(wait);
  await expect.poll(async () => (await rig(page)).act, { timeout: 60000 }).toBe('sail');
  expect(errors).toEqual([]);
});

test('every camera keeps her in the picture at rest, planing and on the foil', async ({ page }) => {
  test.setTimeout(150000);
  const errors = await aboard(page);
  const views = await page.evaluate(() => {
    const G = SAILING_GAME, w = G.scene, P = SailPhysics, T = THREE, out = [];
    window.requestAnimationFrame = () => 0; w.render = () => {};
    for (const [what, wind, kit] of [['rest', 3, { throttle: 0 }], ['planing', 9, { throttle: 1 }], ['foil', 9, { throttle: 1, foil: true }]]) {
      const env = { ...P.DEFAULT_ENV, boatId: 'windsurfer', shelter: false, speed: wind, waveHeight: .2, gusts: 0, direction: 0, difficulty: 'easy' }, theta = Math.PI / 2 + 1.8;
      const start = () => TackSimulation.createBoat('windsurfer', { x: 0, y: -13000, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta) }, env);
      const step = s => TackSimulation.stepBoat(s, { steer: Math.max(-1, Math.min(1, 2.2 * Math.atan2(Math.sin(s.theta - theta), Math.cos(s.theta - theta)))), trim: 0, crewPose: 2, difficulty: 'easy', motor: kit }, env, 1 / 60);
      const s = start(); for (let i = 0; i < 60 * 14; i++) step(s);
      for (let mode = 0; mode < 5; mode++) {
        w.lastTime = -1; w.craft.eye = w.craft.gaze = null; w.cameraMode = mode;
        for (let i = 0; i < 90; i++) { step(s); if (i % 3 === 2) w.update(s, env, { marks: [] }, 1 / 20); }
        w.camera.updateMatrixWorld(); w.hull.updateWorldMatrix(true, true);
        const bow = w.hull.localToWorld(new T.Vector3(mode === 4 ? 1.1 : 0, .1, 0)).project(w.camera);
        out.push({ what, mode, knots: Math.hypot(s.vx, s.vy) * 1.944, away: w.camera.position.distanceTo(w.boatRoot.position), above: w.camera.position.y, x: bow.x, y: bow.y, z: bow.z });
      }
    }
    return out;
  });
  for (const v of views) {
    const name = v.what + ', camera ' + v.mode + ' ' + JSON.stringify(v);
    expect(v.above, name).toBeGreaterThan(.1); expect(v.z, name).toBeLessThan(1);
    if (v.mode !== 4) { expect(Math.abs(v.x), name).toBeLessThan(.9); expect(Math.abs(v.y), name).toBeLessThan(1); }
  }
  expect(views.find(v => v.what === 'planing').knots).toBeGreaterThan(18);
  expect(errors).toEqual([]);
});

test('another player sees the sailor standing at the boom', async ({ page }) => {
  const errors = await aboard(page);
  // Over the network a boat comes without the joints of her crew.
  const heads = await page.evaluate(() => {
    const G = SAILING_GAME, w = G.scene; window.requestAnimationFrame = () => 0; w.render = () => {};
    const s = { ...G.state }, look = () => { TackWindsurf.update(w, s, G.env); w.hull.updateWorldMatrix(true, true); return w.hull.worldToLocal(w.craft.person.head.getWorldPosition(new THREE.Vector3())).toArray(); };
    const own = look(); w.craft.person.head.position.set(0, 0, 0); s.crewJoints = undefined; return { own, seen: look() };
  });
  expect(heads.seen[1]).toBeGreaterThan(1);
  heads.own.forEach((v, i) => expect(heads.seen[i]).toBeCloseTo(v, 1));
  expect(errors).toEqual([]);
});

test('she sounds like water and wind: louder planing, and silent when off', async ({ page }) => {
  await aboard(page);
  const heard = await page.evaluate(async () => {
    const listen = async (V, rig, volume, more = {}) => {
      const rate = 22050, ctx = new OfflineAudioContext(1, rate * 2, rate), voice = TackWindsurfAudio.create(ctx, ctx.destination);
      const state = t => ({ boatId: 'windsurfer', time: t, vx: V, vy: 0, wind: { aws: 8 }, motor: { act: 'sail', rig: { luff: 0, belly: .8, wet: 0, ...rig }, wetArea: .5, lift: 0, bite: 200, slam: 0, foil: false, ...more } });
      for (let t = .01; t < 2; t += .1) ctx.suspend(t).then(() => { voice.update(state(t), volume); ctx.resume(); });
      const d = (await ctx.startRendering()).getChannelData(0).slice(rate);
      return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
    };
    return { glide: await listen(2, {}, .7), planing: await listen(12, {}, .7), loose: await listen(.3, { luff: 1, belly: 0 }, .7), flying: await listen(12, {}, .7, { foil: true, lift: 1, wetArea: 0 }), off: await listen(12, {}, 0) };
  });
  expect(heard.planing).toBeGreaterThan(heard.glide * 1.8);
  expect(heard.flying).toBeLessThan(heard.planing * .9);
  expect(heard.loose).toBeGreaterThan(.004);
  expect(heard.planing).toBeLessThan(.45); expect(heard.off).toBe(0);
});
