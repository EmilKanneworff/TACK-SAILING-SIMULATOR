// The sliders under Detaljer in the game itself: engine and steering on boats
// with a motor, steering and sails on sailing boats,
// kept in the browser, and read by the physics.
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

async function aboard(page, boat) {
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(id => { document.querySelector('#boatPicker [data-boat="'+id+'"]').click(); }, boat);
  await page.click('#startButton');
  await page.waitForFunction(id => SAILING_GAME.state.boatId === id && SAILING_GAME.state.time > .2, boat);
  await page.evaluate(() => document.getElementById('telemetryToggle').click());
}
const set = (page, key, value) => page.locator('#handling-' + key).evaluate((input, v) => { input.value = v; input.dispatchEvent(new Event('input')); }, value);

for (const boat of ['rib', 'gummi', 'ferry']) test(`${boat} has the two sliders, and they are kept`, async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await aboard(page, boat);
  await expect(page.locator('#handlingTune')).toBeVisible();
  for (const key of ['power', 'steer']) {
    await expect(page.locator('#handling-' + key)).toHaveValue('1');
    await expect(page.locator('#handling-' + key)).toHaveAttribute('max', key === 'power' ? '10' : '2');
  }
  await set(page, 'power', '5');
  await set(page, 'steer', '1.5');
  expect(await page.evaluate(id => SailingPowerboat.tuning[id], boat)).toEqual({ power: 5, steer: 1.5 });
  await aboard(page, boat);
  await expect(page.locator('#handling-power')).toHaveValue('5');
  await expect(page.locator('#handling-steer')).toHaveValue('1.5');
  expect(errors).toEqual([]);
});

// A sailing boat without a motor steers by her rudder alone: she gets steering
// and sail power, but no engine (owner, 30 Dec).
test('a sailing boat without a motor has steering and sails, no engine', async ({ page }) => {
  test.setTimeout(120000);
  await aboard(page, 'laser');
  await expect(page.locator('#handlingTune')).toBeVisible();
  await expect(page.locator('#handling-steer')).toBeVisible();
  await expect(page.locator('#handling-sail')).toBeVisible();
  await expect(page.locator('#handling-power')).toBeHidden();
  await set(page, 'steer', '2');
  expect(await page.evaluate(() => SailingPowerboat.tuning.laser.steer)).toBe(2);
});

test('a windsurfer has no sliders', async ({ page }) => {
  await aboard(page, 'windsurfer');
  await expect(page.locator('#handlingTune')).toBeHidden();
});
