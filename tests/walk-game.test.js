// Going ashore in the game itself: made fast in Faaborg, ashore with E, thirty
// metres along the quay and back, aboard again, cast off and away.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { moorInFaaborg, walkTo, place } = require('./fixtures/ashore');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader', '--use-angle=metal'] } });

let server;
const PORT = String(34800 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

for (const boat of ['rib', 'dinghy']) test(boat + ': ashore, along the quay, back aboard and off again', async ({ page }) => {
  test.setTimeout(600000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  const quay = await moorInFaaborg(page, 'http://127.0.0.1:' + PORT, boat);
  const moored = await page.evaluate(() => ({ x: SAILING_GAME.state.x, y: SAILING_GAME.state.y }));

  // The RIB by H and then E, the dinghy by a short press on E.
  if (boat === 'rib') await page.keyboard.press('KeyH');
  await page.keyboard.press('KeyE');
  await expect(page.locator('body')).toHaveClass(/on-foot/);
  await expect(page.locator('#sailingDock')).toBeHidden();
  // The physics is told that nobody is at the helm.
  await expect.poll(() => page.evaluate(() => SAILING_GAME.state.ashore)).toBe(true);
  // Over the side and up.
  await page.waitForTimeout(2800);
  // Dragging turns him, and A steps to the side without turning him.
  const before = await place(page);
  await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.move(740, 300, { steps: 8 }); await page.mouse.up();
  await expect.poll(async () => Math.abs((await place(page)).turn - before.turn)).toBeGreaterThan(.1);
  const turned = await place(page);
  await page.keyboard.down('KeyA'); await page.waitForTimeout(400); await page.keyboard.up('KeyA');
  expect((await place(page)).turn).toBe(turned.turn);
  const from = await place(page);
  // Thirty metres along the quay, and back to the boat.
  await walkTo(page, quay.along(2));
  const start = await place(page);
  // Walking is about 5 km/h.
  expect(await walkTo(page, quay.along(12))).toBeLessThan(1.6);
  // Running forward is between 15 and 20 km/h. He is faced along the quay first.
  const on = quay.along(32);
  await page.evaluate(to => { const w = SAILING_GAME.walker; w.turn = w.face = Math.atan2(to.y - w.at.y, to.x - w.at.x); }, on);
  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW');
  await page.waitForFunction(() => SAILING_GAME.walker.pace > 4.5 && SAILING_GAME.walker.pace < 5.6, null, { timeout: 30000 });
  await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
  await walkTo(page, on, 1.5, true);
  const far = await place(page);
  expect(Math.hypot(far.x - start.x, far.y - start.y)).toBeGreaterThan(28);
  // Too far to get aboard, and the keys of the boat do nothing.
  await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyM');
  await expect(page.locator('body')).toHaveClass(/on-foot/);
  await walkTo(page, quay.along(8));
  await walkTo(page, from, 1.2);
  const held = await page.evaluate(() => ({ x: SAILING_GAME.state.x, y: SAILING_GAME.state.y, lines: SAILING_GAME.state.gear.berth.lines.length }));
  expect(Math.hypot(held.x - moored.x, held.y - moored.y)).toBeLessThan(1.5);
  expect(held.lines).toBe(4);

  await page.keyboard.press('KeyE');
  await expect(page.locator('body')).not.toHaveClass(/on-foot/);
  expect(await page.evaluate(() => SAILING_GAME.state.ashore)).toBeFalsy();
  await expect(page.locator('#sailingDock, #craftLever').first()).toBeVisible();
  // Cast off, and under way.
  if (boat === 'rib') {
    await page.keyboard.press('KeyM');
    await page.waitForFunction(() => !SAILING_GAME.state.gear.berth, null, { timeout: 30000 });
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowUp');
  } else await page.evaluate(() => { const s = SAILING_GAME.state; TackGear.order('berth', false); });
  await page.waitForFunction(() => !SAILING_GAME.state.gear.berth, null, { timeout: 30000 });
  await page.waitForFunction(([x, y]) => Math.hypot(SAILING_GAME.state.x - x, SAILING_GAME.state.y - y) > 1, [moored.x, moored.y], { timeout: 45000 });
  expect(errors).toEqual([]);
});
