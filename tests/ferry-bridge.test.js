const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: '34177' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function board(page) {
  await page.goto('http://127.0.0.1:34177');
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(() => {
    // An own berth in open water keeps this test apart from the harbour map.
    for (const p of SeaChart.ports) delete p.ferryBerth;
    SeaChart.ports.find(p => p.id === 'faaborg-havn').ferryBerth = { x: 0, y: -13000, heading: -1, quayX: -3.8, quayY: -12994 };
    const pick = document.getElementById('introBoat');
    pick.value = 'ferry'; pick.onchange();
  });
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.motor?.moored);
}
const motor = page => page.evaluate(() => { const m = SAILING_GAME.state.motor; return { shaft: m.shaft, ramp: m.ramp, moored: m.moored, passengers: m.passengers, bow: m.bow, throttle: m.throttle }; });

test('the ferry starts at the quay and leaves on the bridge controls', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await board(page);
  await expect(page.locator('#bridgePanel')).toBeVisible();
  await expect(page.locator('#sheetControl')).toBeHidden();
  await expect.poll(async () => (await motor(page)).passengers, { timeout: 15000 }).toBeGreaterThan(1);
  await page.keyboard.press('KeyF');
  await expect.poll(async () => (await motor(page)).ramp, { timeout: 25000 }).toBe(0);
  await page.keyboard.press('KeyM');
  await expect.poll(async () => (await motor(page)).moored).toBe(null);
  await page.click('[data-lever="1"]'); await page.click('[data-lever="1"]');
  await expect(page.locator('#bridgeOrder')).toHaveText('Frem 20 %');
  await expect.poll(async () => (await motor(page)).shaft).toBeGreaterThan(.1);
  await page.keyboard.press('KeyN');
  await expect(page.locator('#bridgeOrder')).toHaveText('Stop');
  await page.keyboard.down('KeyE');
  await expect.poll(async () => (await motor(page)).bow).toBe(-1);
  await page.keyboard.up('KeyE');
  await expect.poll(async () => (await motor(page)).bow).toBe(0);
  expect(errors).toEqual([]);
});

test('power ahead lets go the lines, raises the ramp and takes her out against the wind', async ({ page }) => {
  await board(page);
  const from = await page.evaluate(() => [SAILING_GAME.state.x, SAILING_GAME.state.y]);
  expect(await page.evaluate(() => SAILING_GAME.scene.ferry.lines.every(l => l.visible))).toBe(true);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowUp');
  await expect.poll(async () => (await motor(page)).moored).toBe(null);
  await expect(page.locator('[data-toggle="moor"]')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await motor(page)).ramp, { timeout: 25000 }).toBe(0);
  const way = await page.evaluate(([x, y]) => Math.hypot(SAILING_GAME.state.x - x, SAILING_GAME.state.y - y), from);
  expect(way).toBeGreaterThan(4);
  expect(await page.evaluate(() => SAILING_GAME.scene.ferry.lines.some(l => l.visible))).toBe(false);
});

test('the lever stops at neutral, and sailing boats keep their own dock', async ({ page }) => {
  await board(page);
  await page.keyboard.press('KeyF'); await page.keyboard.press('KeyM');
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(700); await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowDown');
  await expect(page.locator('#bridgeOrder')).toHaveText('Stop');
  await page.waitForTimeout(500);
  await expect(page.locator('#bridgeOrder')).toHaveText('Stop');
  await page.keyboard.up('ArrowDown');
  await page.keyboard.down('ArrowDown');
  await expect(page.locator('#bridgeOrder')).toContainText('Bak');
  await page.keyboard.up('ArrowDown');
  await page.evaluate(() => document.querySelector('[data-boat="yacht"]').click());
  await expect(page.locator('#bridgePanel')).toBeHidden();
  await expect(page.locator('#sheetControl')).toBeVisible();
});
