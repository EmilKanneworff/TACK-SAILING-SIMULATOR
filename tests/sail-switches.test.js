'use strict';
const { openSails, sailDial, chooseSail, chooseBoat } = require('../scripts/browser-setup.cjs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader'] } });

async function sail(page, boat, difficulty = 'easy') {
  await page.clock.install();
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  await chooseBoat(page, boat);
  await page.selectOption('#introDifficulty', difficulty);
  await page.click('#startButton');
  await page.clock.runFor(500);
}
// Steady wind and open water on the given point of sail.
async function heading(page, twa, speed = 6) {
  await page.evaluate(({ twa, speed }) => {
    const { state, env } = SAILING_GAME, P = SailPhysics, theta = (90 - twa) * P.DEG;
    Object.assign(env, { speed, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false });
    Object.assign(state, P.createState({ boatId: state.boatId, x: 0, y: -5000, time: state.time, theta,
      vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta), sheet: .5 }, env));
    SailingWeather.initialize(state, env);
  }, { twa, speed });
}
// A dial says how it stands to the eye with a figure, and in words to a reader.
const isOn = (page, type, on) => expect(sailDial(page, type)).toHaveAttribute('aria-pressed', String(on));
const says = (page, type, words) => expect(sailDial(page, type)).toHaveAccessibleName(words);
const percent = async (page, type) => {
  const text = (await sailDial(page, type).locator('.dial-ring').innerText()).replace(/\s/g, '');
  expect(text).toMatch(/^\d+%$/);return parseInt(text, 10);
};
const note = page => page.locator('#gearDials .dial-note');
const inRing = (page, type) => page.locator('.menu-ring [data-part=' + type + ']');

for (const difficulty of ['easy', 'hard']) test('one press takes a sail down and another sets it again with live progress on ' + difficulty, async ({ page }) => {
  await sail(page, 'yacht', difficulty);
  await openSails(page);
  await says(page, 'main', /^Storsejl: Fuldt, \d+ m²$/);
  await page.keyboard.press('Digit4');
  await isOn(page, 'main', false);
  await page.clock.runFor(1000);
  const falling = await percent(page, 'main'), high = await inRing(page, 'main').evaluate(e => e.getBoundingClientRect().height);
  await page.clock.runFor(1000);
  expect(await percent(page, 'main')).toBeGreaterThan(falling);
  expect(await inRing(page, 'main').evaluate(e => e.getBoundingClientRect().height)).toBeLessThan(high);
  await page.clock.runFor(4000);
  await says(page, 'main', 'Storsejl: Nede');
  await expect(inRing(page, 'main')).not.toHaveAttribute('data-up', '');
  expect(await page.evaluate(() => SAILING_GAME.state.sailSet.main)).toBe(0);

  await page.keyboard.press('Digit4');
  await isOn(page, 'main', true);
  await page.clock.runFor(2000);
  const early = await percent(page, 'main');
  const real = await page.evaluate(() => 100 * SAILING_GAME.state.sailSet.main);
  expect(early).toBeGreaterThan(15);
  expect(Math.abs(early - real)).toBeLessThan(6);
  await page.clock.runFor(2000);
  expect(await percent(page, 'main')).toBeGreaterThan(early);
  await page.clock.runFor(4000);
  await says(page, 'main', /^Storsejl: Fuldt, \d+ m²$/);
  await expect(page.locator('.menu-ring')).toBeVisible();
});

test('a second click midway turns the sail around', async ({ page }) => {
  await sail(page, 'yacht');
  await openSails(page);
  await sailDial(page, 'jib').click();
  await page.clock.runFor(1200);
  await says(page, 'jib', 'Fok: Rulles ind…');
  const left = await page.evaluate(() => SAILING_GAME.state.sailSet.jib);
  expect(left).toBeGreaterThan(.3);
  expect(left).toBeLessThan(.9);
  await sailDial(page, 'jib').click();
  await page.clock.runFor(600);
  await says(page, 'jib', 'Fok: Rulles ud…');
  expect(await percent(page, 'jib')).toBeGreaterThan(100 * left);
  expect(await page.evaluate(() => SAILING_GAME.state.sailSet.jib)).toBeGreaterThan(left);
  await page.clock.runFor(3000);
  await says(page, 'jib', 'Fok: Oppe');
});

test('every sail is set by itself, and the sheet moves only when the sailor picks another sail', async ({ page }) => {
  await sail(page, 'yacht', 'hard');
  await heading(page, 128);
  await openSails(page);
  await expect(page.locator('[data-sheet-sail=gennaker]')).toBeHidden();
  await sailDial(page, 'gennaker').click();
  await page.clock.runFor(1500);
  await expect(page.locator('#sailPlanName')).toHaveText('Storsejl');
  await says(page, 'gennaker', 'Gennaker: Sættes…');
  expect(await percent(page, 'gennaker')).toBeGreaterThan(5);
  await page.clock.runFor(4000);
  await says(page, 'jib', 'Fok: Oppe');

  // The gennaker's picture by the sheet hands her sheet to the sailor.
  await chooseSail(page, 'gennaker');
  await expect(page.locator('#sailPlanName')).toHaveText('Gennaker');
  await expect(page.locator('[data-sheet-sail=gennaker]')).toHaveAttribute('aria-pressed', 'true');

  // The jib can be rolled in and out behind her.
  await sailDial(page, 'jib').click();
  await page.clock.runFor(4000);
  await says(page, 'jib', 'Fok: Rullet ind');
  await isOn(page, 'gennaker', true);

  // Another downwind sail needs the same halyard, so it replaces the first.
  await sailDial(page, 'code0').click();
  await page.clock.runFor(500);
  await isOn(page, 'gennaker', false);
  await isOn(page, 'code0', true);
  await says(page, 'code0', 'Code 0: Venter');
  await expect(note(page)).toHaveText('Gennakeren tages ned først.');
  await page.clock.runFor(5500);

  // With the sail down, its sheet goes back to the mainsail. The jib stays in.
  await sailDial(page, 'code0').click();
  await page.clock.runFor(5000);
  await expect(page.locator('#sailPlanName')).toHaveText('Storsejl');
  await says(page, 'jib', 'Fok: Rullet ind');
  await sailDial(page, 'jib').click();
  await page.clock.runFor(4000);
  await says(page, 'jib', 'Fok: Oppe');
  // Skøde, on the third page, hands the sheet to the next sail that is up.
  await page.keyboard.press('KeyF'); await page.keyboard.press('KeyF');
  await page.keyboard.press('Digit4');
  await expect(page.locator('#sailPlanName')).toHaveText('Fok');
  await page.keyboard.press('Digit4');
  await expect(page.locator('#sailPlanName')).toHaveText('Storsejl');
});

test('a sail that must wait says what it waits for and leaves the mainsheet working', async ({ page }) => {
  await sail(page, 'dinghy');
  await heading(page, 45);
  await page.clock.runFor(200);
  await openSails(page);
  await sailDial(page, 'gennaker').click();
  await page.clock.runFor(300);
  await isOn(page, 'gennaker', true);
  await says(page, 'gennaker', 'Gennaker: Venter');
  await expect(note(page)).toHaveText(/^Gennaker venter\. Fald af til \d+°, så sætter besætningen sejlet\.$/);
  await expect(page.locator('#sailPlanName')).toHaveText('Storsejl');
  await expect(page.locator('#sheetControl')).toBeEnabled();
  await sailDial(page, 'gennaker').click();
  await page.clock.runFor(200);
  await isOn(page, 'gennaker', false);
  await says(page, 'gennaker', /^Gennaker: Fald af til \d+°$/);
  await expect(note(page)).toHaveText('');
});

test('a capsized boat and a fixed wing refuse the order with a reason', async ({ page }) => {
  await sail(page, 'ac72');
  await openSails(page);
  await says(page, 'main', /^Vinge: Fuld kraft, \d+ m²$/);
  await page.keyboard.press('Digit4');
  await page.clock.runFor(100);
  await isOn(page, 'main', true);
  await expect(page.locator('#toast')).toHaveText('Vingen er fast og kan ikke tages ned på vandet.');
  // Read both answers at once, before the crew starts to right the boat.
  const answers = await page.evaluate(() => {
    const { state } = SAILING_GAME, jib = document.querySelector('#gearDials [data-dial=sail-jib]');
    const press = key => {
      state[key] = true;
      jib.click();
      state[key] = false;
      return [jib.hasAttribute('data-off'), jib.getAttribute('aria-pressed'), document.querySelector('#gearDials .dial-note').textContent];
    };
    return [press('capsized'), press('recovering')];
  });
  expect(answers).toEqual([
    [true, 'true', 'Båden er kæntret. Sejlene kan bruges, når den er rejst.'],
    [true, 'true', 'Vent, til båden er rettet op.']
  ]);
});

test('the keyboard opens the sails, reefs one and keeps the sailing keys', async ({ page }) => {
  await sail(page, 'laser');
  const button = page.locator('#sailPlanToggle');
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.menu-ring')).toBeHidden();
  await sailDial(page, 'main').focus();
  await page.keyboard.press('Space');
  await page.clock.runFor(1000);
  await expect(page.locator('.menu-ring')).toBeVisible();
  await expect(sailDial(page, 'main')).toBeFocused();
  await says(page, 'main', /^Storsejl: Reb 1, [\d,]+ m²$/);
  await page.keyboard.press('Digit4');
  await isOn(page, 'main', false);
  await page.keyboard.press('Digit4');
  await isOn(page, 'main', true);
  await page.keyboard.down('ArrowRight');
  await page.clock.runFor(500);
  expect(await page.evaluate(() => SAILING_GAME.state.steerIntent)).toBeGreaterThan(.2);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu-ring')).toBeHidden();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('b');
  await expect(page.locator('#boatPicker')).toBeVisible();
});

test.describe('phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('the sails fit with the steering buttons and are large enough to tap', async ({ page }) => {
    await sail(page, 'yacht');
    for (const [width, height] of [[390, 844], [320, 600], [844, 390], [667, 340]]) {
      await page.setViewportSize({ width, height });
      await page.clock.runFor(300);
      await page.locator('#sailPlanToggle').tap();
      await page.clock.runFor(300);
      await sailDial(page, 'sheet').tap();
      await page.clock.runFor(300);
      const label = width + 'x' + height;
      const seen = await page.evaluate(() => {
        const box = element => element.getBoundingClientRect().toJSON(), dials = [...document.querySelectorAll('#gearDials .gear-dial')].filter(e => e.offsetWidth);
        return { ring: box(document.querySelector('.menu-ring')), dock: box(document.getElementById('sailingDock')), dials: dials.map(box),
          steering: ['steerLeftKey', 'steerRightKey', 'haulKey', 'easeKey'].map(id => box(document.getElementById(id))),
          clipped: dials.filter(e => { const n = e.querySelector('.dial-name'); return n.scrollWidth > n.clientWidth + 1; }).map(e => e.dataset.dial) };
      });
      expect(seen.dials.length, label).toBeGreaterThanOrEqual(7);
      expect(seen.ring.top, label).toBeGreaterThanOrEqual(0);
      expect(seen.ring.bottom, label).toBeLessThanOrEqual(seen.dock.top);
      expect(seen.dock.top, label).toBeGreaterThanOrEqual(0);
      expect(seen.clipped, label).toEqual([]);
      for (const box of seen.dials) {
        expect(box.width, label).toBeGreaterThanOrEqual(44);
        expect(box.height, label).toBeGreaterThanOrEqual(44);
        expect(box.left, label).toBeGreaterThanOrEqual(0);
        expect(box.right, label).toBeLessThanOrEqual(width);
        expect(box.bottom, label).toBeLessThanOrEqual(height);
        for (const key of seen.steering) expect(box.right <= key.left + 1 || key.right <= box.left + 1 || box.bottom <= key.top + 1 || key.bottom <= box.top + 1, label).toBe(true);
      }
      await page.locator('#sailPlanToggle').tap();
      await page.clock.runFor(200);
      await expect(page.locator('.menu-ring')).toBeHidden();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.runFor(300);
    await openSails(page);
    await sailDial(page, 'jib').tap();
    await page.clock.runFor(800);
    await isOn(page, 'jib', false);
    await says(page, 'jib', 'Fok: Rulles ind…');
  });
});
