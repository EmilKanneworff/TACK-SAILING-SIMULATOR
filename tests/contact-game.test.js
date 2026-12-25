// Collisions in the game itself: the same blow at every frame rate, and the
// picture of the shapes that can be asked for.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 760, height: 480 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34700 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

// The test hands out the frames itself, so that the rate is exactly the one asked for.
async function aboard(page, boat, address = '') {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: { speed: .5, direction: 250, gusts: 0, waveHeight: 0, chop: 0 }, personal: { quality: 'low', difficulty: 'hard', volume: 0 } }));
    const real = requestAnimationFrame.bind(window), waiting = []; let held = false, clock = 0;
    window.requestAnimationFrame = f => held ? waiting.push(f) : real(f);
    window.hold = () => { held = true; clock = performance.now(); };
    window.tick = ms => { clock += ms; for (const f of waiting.splice(0)) f(clock); };
  });
  await page.goto('http://127.0.0.1:' + PORT + '/' + address);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(id => { const pick = document.getElementById('introBoat'); pick.value = id; pick.onchange(); }, boat);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .2);
  await page.evaluate(() => hold());
  await page.waitForTimeout(200);
  return errors;
}
const put = (page, pose) => page.evaluate(p => {
  const s = SAILING_GAME.state;
  Object.assign(s, { time: 100, omega: 0, heel: 0, heelRate: 0, pitch: 0, pitchRate: 0, heaveVelocity: 0, rudder: 0 }, p);
  if (s.motor) { s.motor.moored = null; s.motor.moorOrder = false; s.motor.throttle = 0; }
}, pose);

test('a RIB at 60 knots meets a quay the same way at 20, 60 and 144 frames a second', async ({ browser }) => {
  test.setTimeout(180000);
  const { createSimulation } = require('../assets/simulation/node'), { drawnWorld } = require('./fixtures/drawn-world'), { bumper } = require('./fixtures/bump');
  const sim = createSimulation(), W = drawnWorld(sim), spot = bumper(sim, W).find('rib', 'quay', 'slant');
  const ends = []; let first = null;
  for (const rate of [20, 60, 144]) {
    const page = await (await browser.newContext()).newPage(), errors = await aboard(page, 'rib');
    await put(page, { x: spot.x, y: spot.y, theta: spot.theta, vx: 31 * Math.cos(spot.course), vy: 31 * Math.sin(spot.course) });
    // How long the start took is no concern here: engine, trim and crew begin alike.
    first ??= await page.evaluate(() => JSON.stringify(SAILING_GAME.state));
    await page.evaluate(text => { const s = SAILING_GAME.state, from = JSON.parse(text); for (const k in s) if (!(k in from)) delete s[k]; Object.assign(s, from); }, first);
    const end = await page.evaluate(async rate => {
      const s = () => SAILING_GAME.state, path = [];
      for (let i = 0; i < 4000 && s().time < 102 - 1e-6; i++) { tick(1000 / rate); if (i % 20 === 0) await new Promise(r => setTimeout(r)); }
      // A slow machine may owe a few steps. They are taken before we look.
      const { time, x, y, theta, heave, vx, vy, omega, heel, pitch } = s(); return { time, x, y, theta, heave, vx, vy, omega, heel, pitch, knocked: s().touch?.n };
    }, rate);
    expect(errors).toEqual([]);
    ends.push({ rate, ...end });
    await page.context().close();
  }
  for (const end of ends) {
    expect(end.knocked, `${end.rate} frames: she never met the quay`).toBeGreaterThan(0);
    // At 20 frames three steps are taken at once, so she may be looked at two steps later.
    expect(Math.abs(end.time - 102)).toBeLessThan(.051);
  }
  const at = e => ({ x: e.x - e.vx * (e.time - 102), y: e.y - e.vy * (e.time - 102), theta: e.theta - e.omega * (e.time - 102) });
  for (const end of ends.slice(1)) {
    const a = at(ends[0]), b = at(end);
    expect(Math.hypot(a.x - b.x, a.y - b.y), `${end.rate} against 20: ${JSON.stringify(ends)}`).toBeLessThan(.02);
    expect(Math.abs(a.theta - b.theta)).toBeLessThan(.02);
  }
});

test('the shapes are shown when they are asked for, and cost nothing otherwise', async ({ page }) => {
  let errors = await aboard(page, 'yacht');
  await page.evaluate(() => { for (let i = 0; i < 6; i++) tick(17); });
  expect(await page.evaluate(() => !!SAILING_GAME.scene.scene.getObjectByName('contact-view'))).toBe(false);
  expect(errors).toEqual([]);
  errors = await aboard(page, 'yacht', '?kollision');
  await page.evaluate(() => { for (let i = 0; i < 6; i++) tick(17); });
  const seen = await page.evaluate(() => { const view = SAILING_GAME.scene.scene.getObjectByName('contact-view'); return { visible: view?.visible, lines: view?.geometry.drawRange.count }; });
  expect(seen.visible).toBe(true);
  expect(seen.lines).toBeGreaterThan(500);
  expect(errors).toEqual([]);
});
