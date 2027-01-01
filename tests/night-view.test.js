// The night in the picture: no lamps by day, and with the night chosen the
// boat's lanterns, the charted lights and the harbour's lamps, drawn by shaders
// that compile, their shine handed to the water.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 960, height: 600 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34440 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

for (const quality of ['high', 'low']) test('the night lights its lamps, quality ' + quality, async ({ page }) => {
  test.setTimeout(180000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 800)); });
  await page.addInitScript(quality => localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: { speed: 3, direction: 250 }, personal: { quality, volume: 0 } })), quality);
  await page.goto('http://127.0.0.1:' + PORT + '/');
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .5);
  expect(await page.evaluate(() => !!SAILING_GAME.scene.nightLights), 'nothing is made by day').toBe(false);
  await page.evaluate(() => {
    const slider = document.getElementById('nightDark');
    slider.value = '1';
    for (const type of ['input', 'change']) slider.dispatchEvent(new Event(type, { bubbles: true }));
  });
  await page.waitForFunction(() => SAILING_GAME.scene.nightLights?.count > 20 && SAILING_GAME.scene.waterUniforms.nightLampCount.value > 0, null, { timeout: 90000 });
  expect(await page.evaluate(() => SAILING_GAME.env.night)).toBe(1);
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});
