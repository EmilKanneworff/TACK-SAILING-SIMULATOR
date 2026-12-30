'use strict';
// The owner's keys: 1, 2 and 3 are the people's place wherever one is, a letter
// opens a group, and 4, 5 and 6 pick in the group that is open.
const { introOption } = require('../scripts/browser-setup.cjs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader'] } });
const errors = [];
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', e => errors.push(e.message)); });
test.afterEach(() => expect(errors).toEqual([]));

async function sail(page, boat) {
  await page.clock.install();
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME && window.TackGear);
  await (await introOption(page, '#introBoat')).selectOption(boat);
  await page.click('#startButton');
  await page.clock.runFor(700);
}
const press = async (page, key, wait = 300) => { await page.keyboard.press(key); await page.clock.runFor(wait); };
const open = page => page.evaluate(() => { const g = TackKeyGroups.now.current() || TackDialMenu.state(); return g && { title: g.title, page: g.page + 1, pages: g.pages, keys: g.keys.map(k => k[0] + ' ' + k[1]) }; });
const pose = page => page.evaluate(() => [1, 2, 3].find(n => document.getElementById('pose' + n).getAttribute('aria-pressed') === 'true'));
const orders = page => page.evaluate(() => ({ ...TackGear.command }));

test('1, 2 and 3 are the weight inside every group of a sailing boat', async ({ page }) => {
  await sail(page, 'yacht');
  for (const letter of ['KeyF', 'KeyG', 'KeyH', 'KeyM']) {
    await press(page, letter);
    for (const n of [1, 3]) {
      const before = await orders(page);
      await press(page, 'Digit' + n);
      expect(await pose(page), letter + ' ' + n).toBe(n);
      expect(await orders(page)).toEqual(before);
    }
    expect((await open(page)).page).toBe(1);
    await press(page, 'Escape');
    expect(await open(page)).toBeNull();
  }
});

test('4, 5 and 6 do nothing outside a group, and follow the group that is open', async ({ page }) => {
  await sail(page, 'yacht');
  const read = () => page.evaluate(() => [{ ...TackGear.command }, +document.getElementById('reefSetting').value, SAILING_GAME.state.sailSet?.main ?? 1]);
  const before = await read();
  for (const n of [4, 5, 6]) await press(page, 'Digit' + n);
  expect(await read()).toEqual(before);
  await press(page, 'KeyF');
  expect(await open(page)).toEqual({ title: 'Sejl', page: 1, pages: 3, keys: ['4 Storsejl', '5 Fok', '6 Reb'] });
  await press(page, 'Digit6');
  expect(await page.locator('#reefSetting').inputValue()).toBe('1');
  await press(page, 'KeyF');
  expect((await open(page)).keys).toEqual(['4 Gennaker', '5 Code 0', '6 Spiler']);
  await press(page, 'KeyF'); await press(page, 'KeyF');
  expect((await open(page)).page).toBe(1);
  await press(page, 'KeyH');
  expect(await open(page)).toEqual({ title: 'Havn', page: 1, pages: 2, keys: ['4 Autopilot', '5 Anker', '6 Fortøj'] });
  await press(page, 'KeyH');
  await press(page, 'Digit4');
  expect((await orders(page)).fenders).toBe(true);
  await press(page, 'KeyG');
  expect(await open(page)).toMatchObject({ title: 'Trim', keys: ['4 Slip', '5 Læg bi', '6 Kicker'] });
  await press(page, 'Digit4');
  expect((await orders(page)).release).toBe(true);
});

test('the engine moves the crew inside, gives Q and E to the bow thruster, and gives them back their place', async ({ page }) => {
  await sail(page, 'yacht');
  await press(page, 'Digit3', 2000);
  await press(page, 'KeyM'); await press(page, 'Digit4', 3000);
  expect((await orders(page)).engine).toBeDefined();
  expect(await pose(page)).toBe(1);
  await page.keyboard.down('KeyQ'); await page.clock.runFor(300);
  expect((await orders(page)).bow).toBe(1);
  await page.keyboard.up('KeyQ');
  await press(page, 'Digit4', 8000);
  expect((await orders(page)).engine).toBeUndefined();
  expect(await pose(page)).toBe(3);
});

test('a motor boat has its trim on 4, 5 and 6 until a group is open, and its people on 1, 2 and 3', async ({ page }) => {
  await sail(page, 'rib');
  const motor = () => page.evaluate(() => ({ trim: SAILING_GAME.state.motor.trim, auto: TackTrim.now.auto, shift: SAILING_GAME.state.motor.shift || 0 }));
  await page.keyboard.down('Digit6'); await page.clock.runFor(2000); await page.keyboard.up('Digit6');
  const up = await motor();
  expect(up.auto).toBe(false);
  await page.keyboard.down('Digit4'); await page.clock.runFor(1000); await page.keyboard.up('Digit4');
  expect((await motor()).trim).toBeLessThan(up.trim);
  await press(page, 'Digit5');
  expect((await motor()).auto).toBe(true);
  await press(page, 'Digit1', 3000);
  expect((await motor()).shift).toBeCloseTo(1, 1);
  await press(page, 'Digit3', 3000);
  expect((await motor()).shift).toBeCloseTo(-1, 1);
  await press(page, 'KeyH');
  expect((await open(page)).keys[0]).toBe('4 Trosser');
  await press(page, 'Digit1', 3000);
  expect((await motor()).shift).toBeCloseTo(1, 1);
  await press(page, 'Escape');
  expect(await open(page)).toBeNull();
});

test('Y opens Vandsport where a tube can be towed, and its key puts the tube out', async ({ page }) => {
  await sail(page, 'speedboat');
  await press(page, 'KeyY');
  expect(await open(page)).toMatchObject({ title: 'Vandsport', page: 1 });
  expect((await open(page)).keys[0]).toMatch(/^4 Badering/);
  await press(page, 'Digit4');
  expect((await orders(page)).tube).toBeTruthy();
  await press(page, 'Escape');
  expect(await open(page)).toBeNull();
});
