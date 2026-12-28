'use strict';
// Let go, stop, haul in: the anchor in the bar, in both looks, by mouse and touch.
const { introOption } = require('../scripts/browser-setup.cjs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader'] } });

async function sail(page, boat, query) {
  await page.clock.install();
  await page.goto(game + query);
  await page.waitForFunction(() => window.SAILING_GAME && window.TackGear);
  await page.locator('#quality').evaluate(s => { s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await (await introOption(page, '#introBoat')).selectOption(boat);
  await page.click('#startButton');
  // At anchor off Faaborg in 13 m of water, sails down and little wind.
  await page.evaluate(() => {
    const { state, env } = SAILING_GAME, P = SailPhysics;
    Object.assign(env, { speed: 4, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false });
    Object.assign(state, P.createState({ boatId: state.boatId, x: 133, y: -140, time: state.time, theta: 2.1, vx: 0, vy: 0, sheet: 0 }, env));
    SailingWeather.initialize(state, env);
  });
  await page.clock.runFor(500);
}
const anchor = page => page.evaluate(() => SailingGear.read(SAILING_GAME.state, SAILING_GAME.env).anchor);
const dial = async page => {
  const own = page.locator('#gearDials [data-dial=anchor]');
  // On a narrow screen under power the anchor waits behind Mere.
  if (await own.count()) { if (!await own.isVisible()) await page.getByRole('button', { name: 'Mere' }).first().click(); return own; }
  const inside = page.locator(':is(#gearFold [data-tool=anchor],#gearDials [data-point=anchor])');
  if (!await inside.count()) await page.locator('#gearDials [data-dial=harbour]').click();
  return inside.first();
};

for (const look of ['a', 'b']) test('look ' + look + ': Slip anker runs the line out, Stop holds it, Hal ind brings it home', async ({ page }) => {
  test.setTimeout(400000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await sail(page, 'yacht', '?anker=' + look);
  const go = page.locator(look === 'a' ? '.anchor-controls .anchor-go' : '.anchor-strip .anchor-go');
  if (look === 'b') await expect(go).toBeHidden();
  await (await dial(page)).click(); await page.clock.runFor(200);
  await expect(go).toHaveText('Stop');
  await page.clock.runFor(14000);
  const first = (await anchor(page)).rode;
  await page.clock.runFor(4000);
  expect((await anchor(page)).rode).toBeGreaterThan(first + 6);
  const panel = page.locator(look === 'a' ? '.anchor-controls' : '.anchor-strip');
  await expect(panel).toContainText('13 m'); await expect(panel).toContainText('×');
  await go.click(); await page.clock.runFor(200);
  await expect(go).toHaveText('Hal ind');
  const held = (await anchor(page)).rode;
  await page.clock.runFor(6000);
  expect(Math.abs((await anchor(page)).rode - held)).toBeLessThan(.6);
  await go.click(); await page.clock.runFor(1000);
  expect((await anchor(page)).phase).toBe('weighing');
  await page.clock.runFor(45000);
  expect((await anchor(page)).phase).toBe('stowed');
  if (look === 'b') await expect(go).toBeHidden(); else await expect(go).toHaveText('Slip anker');
  expect(errors).toEqual([]);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  test('the strip and its button are within reach of a finger', async ({ page }) => {
    test.setTimeout(400000);
    await sail(page, 'rib', '?anker=b');
    await (await dial(page)).tap(); await page.clock.runFor(3000);
    const go = page.locator('.anchor-strip .anchor-go'), box = await go.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44); expect(box.x + box.width).toBeLessThanOrEqual(390);
    await go.tap(); await page.clock.runFor(300);
    await expect(go).toHaveText('Hal ind');
  });
});
