// Ø puts the binoculars to the eye: the picture comes nearer, the bearing under
// it is the boat's heading, a drag turns them, and the camera is untouched after.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34420 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

test('the binoculars show a steady bearing and leave the camera as it was', async ({ page }) => {
  test.setTimeout(180000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: { speed: 3, direction: 250, waveHeight: 0, chop: 0, gusts: 0 }, personal: { quality: 'low', volume: 0 } })));
  await page.goto('http://127.0.0.1:' + PORT + '/');
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .3);
  await page.keyboard.press('Quote');
  await expect(page.locator('#binoculars')).toBeVisible();
  const heading = await page.evaluate(() => (Math.round(90 - SAILING_GAME.state.theta * 180 / Math.PI) % 360 + 360) % 360);
  const read = async () => parseInt(await page.locator('#binoculars b').textContent(), 10);
  expect(Math.abs((await read() - heading + 540) % 360 - 180)).toBeLessThanOrEqual(2);
  const first = await read();
  await page.waitForTimeout(1500);
  expect(await read(), 'the number stands still').toBe(first);
  // The camera of the game is not zoomed between pictures.
  expect(await page.evaluate(() => [SAILING_GAME.scene.camera.zoom, TackBinoculars.zoom])).toEqual([1, 7]);
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(900, 360, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  // 260 points at .0052 radians, a seventh as fast: about 11 degrees.
  const turned = (await read() - first + 360) % 360;
  expect(turned).toBeGreaterThanOrEqual(8);
  expect(turned).toBeLessThanOrEqual(14);
  await page.keyboard.press('Escape');
  await expect(page.locator('#binoculars')).toBeHidden();
  expect(await page.evaluate(() => SAILING_GAME.scene.camera.zoom)).toBe(1);
  // Not in the helicopter or the seaplane (owner, 2 January): Ø does nothing
  // there, and glasses taken up on the boat come down when she goes aloft.
  await page.keyboard.press('Quote');
  await expect(page.locator('#binoculars')).toBeVisible();
  await page.evaluate(() => TackAirMode.enter('libel', { get state() { return SAILING_GAME.state; }, env: () => SAILING_GAME.env, bottom: () => {} }));
  await expect(page.locator('#binoculars')).toBeHidden();
  await page.keyboard.press('Quote');
  await page.waitForTimeout(500);
  await expect(page.locator('#binoculars')).toBeHidden();
  expect(await page.evaluate(() => TackBinoculars.on)).toBe(false);
  expect(errors).toEqual([]);
});
