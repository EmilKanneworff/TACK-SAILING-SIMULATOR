// The damage in the game itself: a blow gives its stage, R puts her back, the
// switch turns it off, and boats not yet included are left alone.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 760, height: 480 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34760 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function aboard(page, boat, damage = 'on') {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(d => {
    localStorage.setItem('tack.damage', d);
    localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: { speed: .5, direction: 250, gusts: 0, waveHeight: 0, chop: 0 }, personal: { quality: 'low', difficulty: 'easy', volume: 0 } }));
  }, damage);
  await page.goto('http://127.0.0.1:' + PORT + '/');
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(id => document.querySelector('#boatPicker [data-boat="' + id + '"]').click(), boat);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .3);
  return errors;
}
function drive(page, boat, speed) {
  const { createSimulation } = require('../assets/simulation/node'), { drawnWorld } = require('./fixtures/drawn-world'), { bumper } = require('./fixtures/bump');
  const sim = createSimulation(), spot = bumper(sim, drawnWorld(sim)).find(boat, 'quay', 'ahead', .5, 8);
  return page.evaluate(p => Object.assign(SAILING_GAME.state, p), { x: spot.x - Math.cos(spot.course) * 5, y: spot.y - Math.sin(spot.course) * 5, theta: spot.theta, vx: speed * Math.cos(spot.course), vy: speed * Math.sin(spot.course), omega: 0 });
}
const run = page => page.evaluate(() => { const r = TackDamageView.run; return r && { stage: r.d.stage, fire: r.d.fire, parts: r.parts.length }; });

test('a violent blow burns, breaks pieces off, and R puts her back', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page, 'speedboat');
  await drive(page, 'speedboat', 24);
  await page.waitForFunction(() => TackDamageView.run?.d.stage === 3, null, { timeout: 60000 });
  const hurt = await run(page);
  expect(hurt.fire).toBe(true);
  expect(hurt.parts).toBeGreaterThan(5);
  expect(hurt.parts).toBeLessThanOrEqual(40);
  await page.keyboard.press('r');
  await page.waitForFunction(() => !TackDamageView.run?.d.stage);
  expect(await page.evaluate(() => SAILING_GAME.scene.sailor?.visible ?? true)).toBe(true);
  expect(errors).toEqual([]);
});

test('with damage off nothing is damaged', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page, 'speedboat', 'off');
  await drive(page, 'speedboat', 24);
  await page.waitForFunction(() => SAILING_GAME.state.touch?.n > 0, null, { timeout: 60000 });
  await page.waitForTimeout(500);
  expect(await run(page)).toBeNull();
  expect(errors).toEqual([]);
});

test('a boat not yet included is left as before', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page, 'rib');
  await drive(page, 'rib', 24);
  await page.waitForFunction(() => SAILING_GAME.state.touch?.n > 0, null, { timeout: 60000 });
  await page.waitForTimeout(500);
  expect(await run(page)).toBeNull();
  expect(errors).toEqual([]);
});

test('the helicopter: a fall tears her apart and R starts again', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page, 'speedboat');
  await page.evaluate(() => TackAirMode.enter('libel', { get state() { return SAILING_GAME.state; }, env: () => SAILING_GAME.env, bottom: () => {} }));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const s = TackAirMode.mode.s; Object.assign(s, { z: s.z + 9, vx: 17, vz: -15, engineOn: false, collective: 0, onGround: false }); });
  await page.waitForFunction(() => TackDamageView.run?.d.stage >= 2, null, { timeout: 60000 });
  expect((await run(page)).parts).toBeGreaterThan(3);
  await page.keyboard.press('r');
  await page.waitForFunction(() => !TackDamageView.run?.d.stage && !TackAirMode.state.crashed);
  expect(errors).toEqual([]);
});
