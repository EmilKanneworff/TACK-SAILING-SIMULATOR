// Every card in the boat picker, boats and the craft that fly, shows a picture
// of its own: a new craft without one would stand out as an empty card.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34640 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

test('every card in the picker, boats and aircraft, has a loaded picture of the card size', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="laser"]').click(); });
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .5);
  await page.keyboard.press('KeyB');
  await page.waitForSelector('#boatPicker [data-air]', { state: 'attached' });
  await page.evaluate(() => document.querySelectorAll('#boatPicker .boat-option img').forEach(i => { i.loading = 'eager'; i.fetchPriority = 'high'; }));
  await page.waitForFunction(() => [...document.querySelectorAll('#boatPicker .boat-option img')].every(i => i.complete), null, { timeout: 30000 });
  const cards = await page.evaluate(() => [...document.querySelectorAll('#boatPicker .boat-option')].map(b => {
    const i = b.querySelector('img');
    return { id: b.dataset.boat || b.dataset.air, w: i?.naturalWidth || 0, h: i?.naturalHeight || 0 };
  }));
  expect(cards.filter(c => c.id && ['libel', 'terne'].includes(c.id)).length).toBe(2);
  for (const c of cards) {
    expect(c.w, `${c.id} has no picture`).toBeGreaterThanOrEqual(800);
    expect(Math.abs(c.w / c.h - 1.6), `${c.id} is not 1.6 : 1`).toBeLessThan(.02);
  }
  expect(errors).toEqual([]);
});
