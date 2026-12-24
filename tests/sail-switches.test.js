'use strict';
const { introOption, openSails } = require('../scripts/browser-setup.cjs');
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
  await (await introOption(page, '#introBoat')).selectOption(boat);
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
const isOn = (page, id, on) => expect(page.locator(id)).toHaveAttribute('aria-pressed', String(on));
const status = (page, id) => page.locator(id + ' small');
const percent = async (page, id) => Number(/(\d+)\s%/.exec(await status(page, id).innerText())?.[1]);

for (const difficulty of ['easy', 'hard']) test('one click takes a sail down and another sets it again with live progress on ' + difficulty, async ({ page }) => {
  await sail(page, 'yacht', difficulty);
  await openSails(page);
  await expect(status(page, '#hoistMain')).toHaveText('Oppe');
  await page.click('#hoistMain');
  await isOn(page, '#hoistMain', false);
  await page.clock.runFor(1000);
  await expect(status(page, '#hoistMain')).toHaveText('Tages ned…');
  const drawn = () => page.locator('#hoistMain .sail-plan-icon i').evaluate(icon => icon.getBoundingClientRect().height);
  const falling = await drawn();
  await page.clock.runFor(1000);
  expect(await drawn()).toBeLessThan(falling);
  await page.clock.runFor(4000);
  await expect(status(page, '#hoistMain')).toHaveText('Nede');
  await expect(page.locator('#sailMessage')).toHaveText('Storsejlet er nede.');
  expect(await page.evaluate(() => SAILING_GAME.state.sailSet.main)).toBe(0);

  await page.click('#hoistMain');
  await isOn(page, '#hoistMain', true);
  await page.clock.runFor(2000);
  const early = await percent(page, '#hoistMain');
  const real = await page.evaluate(() => 100 * SAILING_GAME.state.sailSet.main);
  expect(early).toBeGreaterThan(15);
  expect(Math.abs(early - real)).toBeLessThan(6);
  await page.clock.runFor(2000);
  expect(await percent(page, '#hoistMain')).toBeGreaterThan(early);
  await page.clock.runFor(4000);
  await expect(status(page, '#hoistMain')).toHaveText('Oppe');
  await expect(page.locator('#sailPlan')).toHaveAttribute('open', '');
});

test('a second click midway turns the sail around', async ({ page }) => {
  await sail(page, 'yacht');
  await openSails(page);
  await page.click('#hoistJib');
  await page.clock.runFor(1200);
  await expect(status(page, '#hoistJib')).toHaveText('Rulles ind…');
  const left = await page.evaluate(() => SAILING_GAME.state.sailSet.jib);
  expect(left).toBeGreaterThan(.3);
  expect(left).toBeLessThan(.9);
  await page.click('#hoistJib');
  await page.clock.runFor(600);
  await expect(status(page, '#hoistJib')).toHaveText(/^Rulles ud… \d+\s%$/);
  expect(await page.evaluate(() => SAILING_GAME.state.sailSet.jib)).toBeGreaterThan(left);
  await page.clock.runFor(3000);
  await expect(status(page, '#hoistJib')).toHaveText('Oppe');
});

test('every sail is set by itself, and the sheet moves only when the sailor picks another sail', async ({ page }) => {
  await sail(page, 'yacht', 'hard');
  await heading(page, 128);
  await openSails(page);
  await expect(page.locator('[data-sail-choice=gennaker]')).toBeHidden();
  await page.click('#gennakerButton');
  await page.clock.runFor(1500);
  await expect(page.locator('#sailPlanName')).toHaveText('Storsejl');
  await expect(status(page, '#gennakerButton')).toHaveText(/^Sættes… \d+\s%$/);
  await page.clock.runFor(4000);
  await expect(status(page, '#hoistJib')).toHaveText('Oppe');
  await expect(page.locator('#hoistJib')).not.toHaveAttribute('aria-disabled', 'true');

  // The gennaker's picture by the sheet hands her sheet to the sailor.
  await page.click('[data-sheet-sail=gennaker]');
  await expect(page.locator('#sailPlanName')).toHaveText('Gennaker');
  await expect(page.locator('[data-sheet-sail=gennaker]')).toHaveAttribute('aria-pressed', 'true');

  // The jib can be rolled in and out behind her.
  await openSails(page);
  await page.click('#hoistJib');
  await page.clock.runFor(4000);
  await expect(status(page, '#hoistJib')).toHaveText('Rullet ind');
  await isOn(page, '#gennakerButton', true);

  // Another downwind sail needs the same halyard, so it replaces the first.
  await page.click('#code0Button');
  await page.clock.runFor(500);
  await isOn(page, '#gennakerButton', false);
  await isOn(page, '#code0Button', true);
  await expect(status(page, '#code0Button')).toHaveText('Venter');
  await expect(page.locator('#sailMessage')).toHaveText('Gennakeren tages ned først.');
  await page.clock.runFor(5500);

  // With the sail down, its sheet goes back to the mainsail. The jib stays in.
  await page.click('#code0Button');
  await page.clock.runFor(5000);
  await expect(page.locator('#sailPlanName')).toHaveText('Storsejl');
  await expect(status(page, '#hoistJib')).toHaveText('Rullet ind');
  await page.click('#hoistJib');
  await page.clock.runFor(4000);
  await expect(status(page, '#hoistJib')).toHaveText('Oppe');
  await page.click('[data-sail-choice=jib]');
  await expect(page.locator('#sailPlanName')).toHaveText('Fok');
  await expect(page.locator('#sailPlan')).not.toHaveAttribute('open', '');
});

test('a sail that must wait says what it waits for and leaves the mainsheet working', async ({ page }) => {
  await sail(page, 'dinghy');
  await heading(page, 45);
  await page.clock.runFor(200);
  await openSails(page);
  await page.click('#gennakerButton');
  await page.clock.runFor(300);
  await expect(status(page, '#gennakerButton')).toHaveText('Venter');
  await expect(page.locator('#sailMessage')).toHaveText('Gennakeren venter på en åbnere kurs. Fald af mod slør.');
  await expect(page.locator('#sailPlanName')).toHaveText('Storsejl');
  await expect(page.locator('#sheetControl')).toBeEnabled();
  await page.click('#gennakerButton');
  await page.clock.runFor(200);
  await isOn(page, '#gennakerButton', false);
  await expect(status(page, '#gennakerButton')).toHaveText('Nede');
});

test('a capsized boat and a fixed wing refuse the order with a reason', async ({ page }) => {
  await sail(page, 'ac72');
  await openSails(page);
  await expect(page.locator('#hoistMain')).toHaveAttribute('aria-disabled', 'true');
  await expect(status(page, '#hoistMain')).toHaveText('Fuld kraft');
  await page.click('#hoistMain', { force: true });
  await page.clock.runFor(100);
  await isOn(page, '#hoistMain', true);
  await expect(page.locator('#sailMessage')).toHaveText('Vingen er fast og kan ikke tages ned på vandet.');
  // Read both answers at once, before the crew starts to right the boat.
  const answers = await page.evaluate(() => {
    const { state } = SAILING_GAME, jib = document.getElementById('hoistJib');
    const press = key => {
      state[key] = true;
      jib.click();
      state[key] = false;
      return [jib.getAttribute('aria-disabled'), jib.getAttribute('aria-pressed'), document.getElementById('sailMessage').textContent];
    };
    return [press('capsized'), press('recovering')];
  });
  expect(answers).toEqual([
    ['true', 'true', 'Båden er kæntret. Sejlene kan bruges, når den er rejst.'],
    ['true', 'true', 'Vent, til båden er rettet op.']
  ]);
});

test('the keyboard opens the sails, switches one and keeps the sailing keys', async ({ page }) => {
  await sail(page, 'laser');
  await page.locator('#sailPlanToggle').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#sailPlan')).toHaveAttribute('open', '');
  await page.keyboard.press('Tab');
  await expect(page.locator('#hoistMain')).toBeFocused();
  await expect(page.locator('#hoistMain')).toHaveAccessibleName('Storsejl');
  await page.keyboard.press('Space');
  await isOn(page, '#hoistMain', false);
  await page.clock.runFor(1000);
  await expect(page.locator('#hoistMain')).toBeFocused();
  await expect(page.locator('#hoistMain')).toHaveAccessibleDescription(/^Rulles ind… .+ m²$/);
  await page.keyboard.press('Enter');
  await isOn(page, '#hoistMain', true);
  await page.keyboard.down('ArrowRight');
  await page.clock.runFor(500);
  expect(await page.evaluate(() => SAILING_GAME.state.steerIntent)).toBeGreaterThan(.2);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(page.locator('#sailPlan')).not.toHaveAttribute('open', '');
  await page.keyboard.press('b');
  await expect(page.locator('#boatPicker')).toBeVisible();
});

test.describe('phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('the sails fit above the steering buttons and are large enough to tap', async ({ page }) => {
    await sail(page, 'yacht');
    for (const [width, height] of [[390, 844], [320, 600], [844, 390], [667, 340]]) {
      await page.setViewportSize({ width, height });
      await page.clock.runFor(300);
      for (const more of [false, true]) {
        if (more) await page.locator('#dockMore').tap();
        await page.clock.runFor(200);
        await openSails(page);
        await page.clock.runFor(200);
        const label = width + 'x' + height + (more ? ' med Mere' : '');
        const seen = await page.evaluate(() => {
          const box = element => element.getBoundingClientRect().toJSON(), panel = document.querySelector('.sail-plan-panel');
          return { panel: box(panel), dock: box(document.getElementById('sailingDock')),
            sideways: panel.scrollWidth - panel.clientWidth,
            toggles: [...panel.querySelectorAll('button')].filter(b => getComputedStyle(b).visibility === 'visible' && b.offsetWidth).map(box),
            clipped: [...panel.querySelectorAll('.sail-toggle')].some(b => b.scrollWidth > b.clientWidth + 1) };
        });
        expect(seen.toggles, label).toHaveLength(7);
        expect(seen.panel.bottom, label).toBeLessThanOrEqual(seen.dock.top);
        expect(seen.panel.top, label).toBeGreaterThanOrEqual(0);
        expect(seen.panel.left, label).toBeGreaterThanOrEqual(0);
        expect(seen.panel.right, label).toBeLessThanOrEqual(width);
        expect(seen.sideways, label).toBeLessThanOrEqual(0);
        expect(seen.clipped, label).toBe(false);
        for (const box of seen.toggles) {
          expect(box.width, label).toBeGreaterThanOrEqual(44);
          expect(box.height, label).toBeGreaterThanOrEqual(44);
        }
        if (more) await page.locator('#dockMore').tap();
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.runFor(300);
    await openSails(page);
    await page.locator('#hoistJib').tap();
    await page.clock.runFor(800);
    await isOn(page, '#hoistJib', false);
    await expect(page.locator('#sailMessage')).toHaveText('Fokken rulles ind…');
  });
});
