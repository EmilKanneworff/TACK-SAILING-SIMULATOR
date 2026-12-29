'use strict';
// The trim menu on G: a dial for each thing that trims the sails, and the boat
// from behind in a ring above them.
const { introOption } = require('../scripts/browser-setup.cjs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader'] } });
const TRIM = { laser: ['release', 'vang', 'board', 'rudder'], dinghy: ['release', 'heaveTo', 'vang', 'traveller'],
  yacht: ['release', 'heaveTo', 'vang', 'traveller', 'preventer'], ac75: ['release'] };
const errors = [];
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', e => errors.push(e.message)); });
test.afterEach(() => expect(errors).toEqual([]));

async function sail(page, boat, twa = 60) {
  await page.clock.install();
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME && window.TackGear);
  await page.locator('#quality').evaluate(s => { s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await (await introOption(page, '#introBoat')).selectOption(boat);
  await page.click('#startButton');
  await page.evaluate(twa => {
    const { state, env } = SAILING_GAME, P = SailPhysics, theta = (90 - twa) * P.DEG;
    Object.assign(env, { speed: 6, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false });
    Object.assign(state, P.createState({ boatId: state.boatId, x: 0, y: -5000, time: state.time, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta), sheet: .5 }, env));
    SailingWeather.initialize(state, env);
  }, twa);
  await page.clock.runFor(700);
}
const press = async (page, key, wait = 300) => { await page.keyboard.press(key); await page.clock.runFor(wait); };
const slide = async (page, value, wait) => { await page.locator('.menu-slide input').evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, value); await page.clock.runFor(wait); };
const dials = page => page.locator('#gearDials [data-point]').evaluateAll(list => list.map(e => e.dataset.point));
const gear = page => page.evaluate(() => { const { vang, traveller, release, heaveTo, preventer } = SailingGear.read(SAILING_GAME.state); return { vang, traveller, release: !!release, heaveTo: !!heaveTo.on, preventer: !!preventer.on }; });

for (const [boat, list] of Object.entries(TRIM)) test('a short press on G shows the trim of ' + boat, async ({ page }) => {
  await sail(page, boat);
  await press(page, 'KeyG');
  expect(await dials(page)).toEqual(list);
  await expect(page.locator('.menu-ring')).toBeVisible();
  await press(page, 'Escape');
  await expect(page.locator('.menu-ring')).toBeHidden();
  // Held, the same key looks round.
  await page.keyboard.down('KeyG');await page.clock.runFor(600);await page.keyboard.up('KeyG');await page.clock.runFor(100);
  await expect(page.locator('.menu-ring')).toBeHidden();
});

test('only one menu is open at a time, and the crew has the numbers back afterwards', async ({ page }) => {
  await sail(page, 'yacht');
  await press(page, 'KeyG');
  await press(page, 'KeyF');
  expect(await dials(page)).toContain('jib');
  await press(page, 'KeyG');
  expect(await dials(page)).toContain('vang');
  await press(page, 'Escape');
  await expect(page.locator('.menu-ring')).toBeHidden();
  await press(page, 'Digit3');
  await expect(page.locator('#pose3')).toHaveAttribute('aria-pressed', 'true');
  expect(await gear(page)).toMatchObject({ vang: .55 });
});

test('the numbers work the gear, and the ring shows what the boat has done', async ({ page }) => {
  await sail(page, 'yacht');
  await press(page, 'KeyG');
  const twist = async () => parseInt(await page.locator('.ring-sum .dial-figure').innerText(), 10), open = await twist();
  // 6 shows the kicker's slider, and the slider sets it.
  await press(page, 'Digit6', 100);
  await expect(page.locator('.menu-slide output')).toHaveText(/^Kicker: /);
  await expect(page.locator('.menu-slide small')).toHaveText(['Løs', 'Stram']);
  await slide(page, 100, 3500);
  expect((await gear(page)).vang).toBeCloseTo(1, 1);
  await expect(page.locator('.menu-slide output')).toHaveText('Kicker: Helt stram');
  expect(await twist()).toBeLessThan(open);
  await press(page, 'Digit6', 100);
  await expect(page.locator('.menu-slide')).toHaveCount(0);
  await press(page, 'Digit4', 1500);
  expect((await gear(page)).release).toBe(true);
  await press(page, 'Digit4', 800);
  expect((await gear(page)).release).toBe(false);
  // The traveller's slider counts up towards the wind, on either tack.
  await press(page, 'KeyG');
  await press(page, 'Digit4', 100);
  await expect(page.locator('.menu-slide small')).toHaveText(['Læ', 'Luv']);
  await slide(page, 60, 3000);
  const { traveller } = await gear(page), side = await page.evaluate(() => Math.sign(SAILING_GAME.state.boom));
  expect(traveller * side).toBeLessThan(-.3);
  // Closing the menu takes the slider with it.
  await press(page, 'Escape');
  await expect(page.locator('.menu-slide')).toHaveCount(0);
});

test('what cannot be used says why', async ({ page }) => {
  await sail(page, 'yacht', 40);
  await page.locator('#sheetControl').evaluate(e => { e.value = 100; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.clock.runFor(4000);
  await press(page, 'KeyG');
  await press(page, 'KeyG');
  await press(page, 'Digit5');
  await expect(page.locator('#gearDials .dial-note')).toHaveText(/^Bom\S+: Bommen skal være ude\.$/);
  expect((await gear(page)).preventer).toBe(false);
});
