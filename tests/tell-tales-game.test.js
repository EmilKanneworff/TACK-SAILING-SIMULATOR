'use strict';
// In the game: the key opens the tell tales in the chart's place, the word at
// the sheet is what the yarns of that sail show, and a motor boat has none.
const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;

async function sail(page, boat) {
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.errors = errors;
  await page.setViewportSize({ width: 1440, height: 840 }); await page.clock.install(); await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(id => { document.querySelector('#boatPicker [data-boat="' + id + '"]').click(); }, boat);
  await page.locator('#startButton').click();
  await page.waitForFunction(() => SAILING_GAME.state.time > .15);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
}
const place = (page, angle) => page.evaluate(angle => {
  const { state, env } = SAILING_GAME, P = SailPhysics, theta = (90 - 200 - angle) * P.DEG;
  Object.assign(env, { speed: 6, direction: 200, gusts: 0, waveHeight: 0, chop: 0, shelter: false, current: 0 });
  Object.assign(state, P.createState({ boatId: state.boatId, x: 0, y: -9500, time: state.time, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta), sheet: .5, crewPose: 2 }, env), { windClimate: { speed: 6, direction: 200, gusts: 0 } });
}, angle);

for (const boat of ['yacht', 'laser']) {
  test(`${boat}: Æ shows the tell tales, and the word at the sheet matches them`, async ({ page }) => {
    test.setTimeout(150000);
    await sail(page, boat);
    await page.locator('#sea').focus(); await page.keyboard.press('Semicolon');
    await expect(page.locator('#tellView')).toBeVisible();
    await expect(page.locator('#map')).toBeHidden();
    for (const [angle, trim, word] of [[90, 100, 'Slæk'], [90, 2, 'Hal ind']]) {
      await place(page, angle); await page.locator('#sheetControl').fill(String(trim)); await page.clock.runFor(4000);
      await expect(page.locator('#trimWord')).toHaveText(word);
      await expect(page.locator('#tellAdvice')).toContainText(word === 'Slæk' ? 'slæk' : 'hal ind');
      // The yarns of the sail in hand say it too.
      await expect(page.locator('#tellCanvas')).toHaveAttribute('aria-label', word === 'Slæk' ? /bag sejlet|læ (løfter|hænger)/ : /blafrer|luv løfter/);
    }
    await page.keyboard.press('Semicolon');
    await expect(page.locator('#tellView')).toBeHidden();
    await expect(page.locator('#map')).toBeVisible();
    expect(page.errors).toEqual([]);
  });
}

// A skiff pressed over with her yarns streaming: the ease is the heel's, and it is said so.
test('heeled too far, the messages say the boat heels', async ({ page }) => {
  test.setTimeout(150000);
  await sail(page, 'skiff');
  await page.locator('#sea').focus(); await page.keyboard.press('Semicolon');
  await page.evaluate(() => { const { env } = SAILING_GAME; env.autoBalance = false; });
  await place(page, 90); await page.locator('#sheetControl').fill('50');
  await page.evaluate(() => { SAILING_GAME.env.speed = 10; SAILING_GAME.state.windClimate.speed = 10; });
  let seen = '';
  for (let i = 0; i < 30 && !seen; i++) {
    await page.clock.runFor(400);
    if ((await page.locator('#trimWord').textContent()) === 'Båden krænger · slæk') seen = await page.locator('#tellAdvice').textContent();
  }
  expect(seen).toBe('Båden krænger · slæk lidt');
  expect(page.errors).toEqual([]);
});

test('a motor boat has no tell tales', async ({ page }) => {
  await sail(page, 'rib');
  await page.clock.runFor(500);
  await expect(page.locator('#tellButton')).toBeHidden();
  await page.locator('#sea').focus(); await page.keyboard.press('Semicolon');
  await expect(page.locator('#tellView')).toBeHidden();
});

test('an aircraft has no tell tales either', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 840 }); await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(() => document.querySelector('[data-air="libel"]').click());
  await page.locator('#startButton').click({ force: true });
  await page.waitForFunction(() => globalThis.TackAirMode?.active);
  await page.waitForTimeout(600);
  await expect(page.locator('#tellButton')).toBeHidden();
  expect(errors).toEqual([]);
});

// The owner's rule: the chart changes when the tell tales are chosen, never
// because one goes into the sails.
test('going into the sails leaves the chart where it is', async ({ page }) => {
  await sail(page, 'yacht');
  const chart = async () => {
    await page.clock.runFor(400);
    await expect(page.locator('#tellView')).toBeHidden();
    await expect(page.locator('#map')).toBeVisible();
  };
  await page.locator('#sea').focus();
  for (const key of ['KeyF', 'Digit4', 'Digit5', 'Digit6', 'KeyF', 'Digit4', 'Escape', 'KeyG', 'Digit4', 'Escape']) {
    await page.keyboard.press(key); await chart();
  }
  for (const name of ['jib', 'main']) {
    await page.evaluate(name => document.querySelector('[data-sheet-sail="' + name + '"]').click(), name); await chart();
  }
  expect(page.errors).toEqual([]);
});

// The sheet right home and the yarns still asking for more: settled she is told
// to fall off; in a turn, with the helm held, never to fall off or luff up.
test('the word never says to fall off in the middle of a turn', async ({ page }) => {
  test.setTimeout(200000);
  await sail(page, 'laser');
  await page.evaluate(() => { TackTellTales.say = () => 1; });
  await place(page, 55); await page.evaluate(() => { SAILING_GAME.env.speed = 3; SAILING_GAME.state.windClimate.speed = 3; });
  await page.locator('#sheetControl').fill('100'); await page.clock.runFor(3000);
  await expect(page.locator('#trimWord')).toHaveText('Fald af');
  await page.locator('#sea').focus(); await page.keyboard.down('d');
  const said = [];
  for (let i = 0; i < 40; i++) {
    await page.clock.runFor(200);
    said.push(await page.locator('#trimWord').textContent());
  }
  await page.keyboard.up('d');
  expect(said.filter(word => /Fald af|Luv op/.test(word)), said.join(', ')).toEqual([]);
  expect(said).toContain('Båden drejer');
});
