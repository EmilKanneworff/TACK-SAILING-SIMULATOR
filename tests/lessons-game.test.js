'use strict';
// In the game: the menu lists the five lessons, and the tell tale lesson can be
// sailed to the end on every sailing boat with the sheet and the helm alone.
// So can the lessons on tacking (not with a square sail), gusts and giving way.
const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;
const shots = process.env.LESSON_SHOTS;

async function open(page, boat, difficulty = 'hard') {
  page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 840 }); await page.clock.install(); await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.selectOption('#introDifficulty', difficulty);
  await page.evaluate(id => { document.querySelector('#boatPicker [data-boat="' + id + '"]').click(); }, boat);
  await page.locator('#startButton').click();
  await page.waitForFunction(() => SAILING_GAME.state.time > .15);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
}
const lesson = async (page, id = 'telltails') => {
  await page.locator('#preferencesButton').click();
  await page.locator('#lessonsButton').click();
  await page.locator('[data-lesson="' + id + '"]').click();
  await expect(page.locator('#lessonCard')).toBeVisible();
};
const step = page => page.locator('#lessonCard small').textContent();
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.jpg'), type: 'jpeg', quality: 82 }); };
// The sheet is worked with the keys a player has: W hauls and S eases.
const facts = page => page.evaluate(() => TackLessons.now.api.facts());
async function press(page, key, ms) {
  await page.locator('#sea').focus(); await page.keyboard.down(key); await page.clock.runFor(ms); await page.keyboard.up(key);
}
// As the word at the sail asks, until the step is done.
async function trimUntil(page, from) {
  for (let i = 0; i < 160; i++) {
    if (await step(page) !== from) return true;
    const { word } = await facts(page);
    if (word) await press(page, word > 0 ? 'w' : 's', 60);
    await page.clock.runFor(440);
  }
  return false;
}
async function sheetUntil(page, key) {
  const from = await step(page);
  await press(page, key, 4000);
  for (let i = 0; i < 20 && await step(page) === from; i++) await page.clock.runFor(500);
  expect(await step(page), key + ': ' + JSON.stringify(await facts(page))).not.toBe(from);
}

const SAILING = ['laser', 'optimist', 'dinghy', 'yacht', 'folkboat', '12metre', 'hobie16', 'skiff', '29er', 'longship', 'windsurfer', 'ac75', 'ac72'];
test('the list of boats here is every sailing boat in the game', async ({ page }) => {
  await open(page, 'laser');
  const all = await page.evaluate(() => [...new Set([...document.querySelectorAll('#boatPicker [data-boat]')].map(b => b.dataset.boat))]
    .filter(id => TackTellTales.sailing(SailingBoats.get(id))));
  expect(all.sort()).toEqual([...SAILING].sort());
});

for (const boat of SAILING) {
  test(`${boat}: the tell tale lesson can be sailed to the end`, async ({ page }) => {
    test.setTimeout(300000);
    await open(page, boat);
    const weather = await page.evaluate(() => [SAILING_GAME.env.speed, SAILING_GAME.env.gusts, SAILING_GAME.env.helmHold]);
    await lesson(page);
    const film = shots && boat === 'laser';
    await page.clock.runFor(1500); if (film) await shot(page, '1-start');
    await page.locator('#lessonNext').click(); await page.clock.runFor(600); if (film) await shot(page, '2-aabn');
    await page.locator('#sea').focus(); await page.keyboard.press('Semicolon'); await page.clock.runFor(600);
    await expect(page.locator('#lessonCard small')).toContainText('3 af 6');
    await page.clock.runFor(1000); if (film) await shot(page, '3-slaek');
    await sheetUntil(page, 's'); if (film) await shot(page, '4-hal');
    await sheetUntil(page, 'w'); if (film) { await page.clock.runFor(400); await shot(page, '5-midt'); }
    await press(page, 's', 500); await page.clock.runFor(300);
    expect(await trimUntil(page, await step(page)), 'no good trim: ' + JSON.stringify(await facts(page))).toBe(true);
    await expect(page.locator('#lessonCard h3')).toHaveText('Prøv selv');
    if (film) await shot(page, '6-proev');
    await page.locator('#sea').focus();
    const from = await page.evaluate(() => SAILING_GAME.state.theta);
    await page.keyboard.down('d');
    for (let i = 0; i < 60; i++) {
      await page.clock.runFor(200);
      if (await page.evaluate(from => Math.abs(Math.atan2(Math.sin(SAILING_GAME.state.theta - from), Math.cos(SAILING_GAME.state.theta - from))) > .5, from)) break;
    }
    await page.keyboard.up('d'); await page.keyboard.press('Digit0'); await page.clock.runFor(2000);
    if (film) await shot(page, '7-drejet');
    expect(await trimUntil(page, await step(page)), 'no good trim after the turn: ' + JSON.stringify(await facts(page))).toBe(true);
    await expect(page.locator('#lessonCard h3')).toHaveText('Godt klaret');
    if (film) await shot(page, '8-klaret');
    // The wind does not jump under her while the card is up; closing it gives
    // the player's own weather back.
    expect(await page.evaluate(() => SAILING_GAME.env.speed)).toBe(5);
    await page.locator('#lessonClose').click();
    expect(await page.evaluate(() => [SAILING_GAME.env.speed, SAILING_GAME.env.gusts, SAILING_GAME.env.helmHold])).toEqual(weather);
    await expect(page.locator('#lessonCard')).toBeHidden();
    await expect(page.locator('.lesson-mark')).toHaveCount(0);
    expect(page.errors).toEqual([]);
  });
}

test('a motor boat is told to choose a sailing boat', async ({ page }) => {
  await open(page, 'rib');
  await page.locator('#preferencesButton').click(); await page.locator('#lessonsButton').click();
  if (shots) await shot(page, '0-liste');
  await expect(page.locator('#lessonList button')).toHaveCount(5);
  await expect(page.locator('#lessonList button:disabled')).toHaveCount(1);
  await page.locator('[data-lesson="telltails"]').click();
  await expect(page.locator('#lessonCard')).toBeHidden();
  await expect(page.locator('#toast')).toContainText('sejlbåd');
});

test('another boat ends the lesson and gives the weather back', async ({ page }) => {
  await open(page, 'laser');
  const speed = await page.evaluate(() => SAILING_GAME.env.speed);
  await page.evaluate(() => { SAILING_GAME.env.speed = 9; });
  await lesson(page);
  expect(await page.evaluate(() => SAILING_GAME.env.speed)).toBe(5);
  await page.evaluate(() => document.querySelector('#boatPicker [data-boat="yacht"]').click());
  await page.clock.runFor(500);
  await expect(page.locator('#lessonCard')).toBeHidden();
  expect(await page.evaluate(() => SAILING_GAME.env.speed)).toBe(speed);
});

// On Let the windsurfer's lever is a share of the best pull, and the sailor
// helps: the lesson must still not get stuck.
for (const boat of ['laser', 'windsurfer']) {
  test(`${boat} on Let: every step of the lesson can be done`, async ({ page }) => {
    test.setTimeout(300000);
    await page.addInitScript(() => localStorage.clear());
    await open(page, boat, 'easy');
    await lesson(page);
    await page.locator('#lessonNext').click();
    await page.locator('#sea').focus(); await page.keyboard.press('Semicolon'); await page.clock.runFor(600);
    await sheetUntil(page, 's');
    // The windsurfer's sailor on Let never hauls too far: that step is left out.
    if (boat === 'windsurfer') await expect(page.locator('#lessonCard small')).toContainText('4 af 5');
    else await sheetUntil(page, 'w');
    expect(await trimUntil(page, await step(page)), JSON.stringify(await facts(page))).toBe(true);
  });
}

// The other three, sailed to the end with the keys a player has.
const title = page => page.locator('#lessonCard h3').textContent();
async function waitStep(page, from, ms = 60000, each) {
  for (let t = 0; t < ms; t += 500) {
    if (await step(page) !== from) return;
    if (each) await each(await facts(page));
    await page.clock.runFor(500);
  }
  expect(await step(page), JSON.stringify(await facts(page))).not.toBe(from);
}
const film = (page, boat, name) => boat === 'laser' ? shot(page, name) : null;
const clean = async page => {
  await expect(page.locator('#lessonCard h3')).toHaveText('Godt klaret');
  expect(await page.evaluate(() => TackCrashLog?.entries?.().filter(e => /lesson|practice|rival/i.test(JSON.stringify(e))) ?? [])).toEqual([]);
  await expect(page.locator('body')).not.toContainText('Spillet måtte stoppe');
  await page.locator('#lessonClose').click();
  expect(await page.evaluate(() => [TackRivalView.fleet, TackRivalView.met])).toEqual([null, undefined]);
  await expect(page.locator('.lesson-mark')).toHaveCount(0);
  expect(page.errors).toEqual([]);
};
// Hold a helm key until she is through the wind, then let the helm be straight.
async function tack(page, key) {
  const from = Math.sign((await facts(page)).twa);
  await page.locator('#sea').focus(); await page.keyboard.down(key);
  for (let i = 0; i < 160; i++) {
    await page.clock.runFor(250);
    const { twa } = await facts(page);
    if (Math.sign(twa) !== from && Math.abs(twa) > 45) break;
  }
  await page.keyboard.up(key); await page.keyboard.press('Digit0');
}
for (const boat of SAILING.filter(b => b !== 'longship')) {
  test(`${boat}: the tacking lesson can be sailed to the end`, async ({ page }) => {
    test.setTimeout(300000);
    await open(page, boat);
    const balance = await page.evaluate(() => SAILING_GAME.env.difficulty);
    await lesson(page, 'tacking'); await page.clock.runFor(1000); await film(page, boat, 'tacking-1');
    await page.locator('#lessonNext').click(); await page.clock.runFor(800); await film(page, boat, 'tacking-2');
    await waitStep(page, await step(page));
    await page.clock.runFor(3000); await film(page, boat, 'tacking-3');
    let from = await step(page); await tack(page, 'a'); await waitStep(page, from);
    await film(page, boat, 'tacking-4');
    await waitStep(page, await step(page));
    expect(await title(page)).toBe('Prøv selv');
    await page.clock.runFor(2000); await film(page, boat, 'tacking-5');
    from = await step(page); await tack(page, 'd'); await waitStep(page, from);
    await film(page, boat, 'tacking-6');
    await clean(page);
    expect(await page.evaluate(() => SAILING_GAME.env.difficulty)).toBe(balance);
  });
}
// The owner: "man skal kunne med begge". The lesson starts on Let, and on
// Svær the player moves the weight over with Q or E and still gets round.
test('laser: the tacking lesson can be taken on Svær too, moving the weight', async ({ page }) => {
  test.setTimeout(300000);
  await open(page, 'laser', 'easy');
  await lesson(page, 'tacking');
  await expect(page.locator('.lesson-level')).toBeVisible();
  await expect(page.locator('.lesson-level [data-level="easy"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.lesson-level [data-level="hard"]').click();
  expect(await page.evaluate(() => SAILING_GAME.env.difficulty)).toBe('hard');
  await page.locator('#lessonNext').click(); await page.clock.runFor(800);
  await waitStep(page, await step(page));
  await page.clock.runFor(3000);
  await expect(page.locator('#lessonText')).toContainText('Q eller E');
  const over = async () => { const { windward } = await facts(page); if (windward) await page.keyboard.press(windward < 0 ? 'q' : 'e'); };
  let from = await step(page); await tack(page, 'a'); await over(); await waitStep(page, from, 60000, over);
  await waitStep(page, await step(page), 60000, over);
  expect(await title(page)).toBe('Prøv selv');
  await page.clock.runFor(2000);
  from = await step(page); await tack(page, 'd'); await over(); await waitStep(page, from, 60000, over);
  expect(await page.evaluate(() => SAILING_GAME.state.capsized)).toBeFalsy();
  await clean(page);
  // Her own Let comes back, and the lesson did not save Svær.
  expect(await page.evaluate(() => SAILING_GAME.env.difficulty)).toBe('easy');
});
test('the Tell tails lesson has no choice of Let or Svær', async ({ page }) => {
  await open(page, 'laser');
  await lesson(page, 'telltails');
  await expect(page.locator('.lesson-level')).toBeHidden();
  expect(page.errors).toEqual([]);
});
test('a square sail is not asked to tack', async ({ page }) => {
  await open(page, 'longship');
  await page.locator('#preferencesButton').click(); await page.locator('#lessonsButton').click();
  await page.locator('[data-lesson="tacking"]').click();
  await expect(page.locator('#lessonCard')).toBeHidden();
  await expect(page.locator('#toast')).toContainText('Råsejl'.slice(1));
});

// Turn some 30 degrees and straighten the helm.
async function turn(page, key, by = .5) {
  const from = await page.evaluate(() => SAILING_GAME.state.theta);
  await page.locator('#sea').focus(); await page.keyboard.down(key);
  for (let i = 0; i < 60; i++) {
    await page.clock.runFor(200);
    if (await page.evaluate(from => Math.abs(Math.atan2(Math.sin(SAILING_GAME.state.theta - from), Math.cos(SAILING_GAME.state.theta - from))), from) > by) break;
  }
  await page.keyboard.up(key); await page.keyboard.press('Digit0');
}
for (const boat of SAILING) {
  test(`${boat}: the lesson on giving way can be sailed to the end`, async ({ page }) => {
    test.setTimeout(300000);
    await open(page, boat);
    await lesson(page, 'rules'); await page.clock.runFor(1000); await film(page, boat, 'rules-1');
    await page.locator('#lessonNext').click();
    let n = 2;
    for (const key of ['d', 'a', 'd', 'd']) {
      const from = await step(page);
      // The card is read and answered. With the Laser the game's own help is
      // waited for: it says that she is the one to keep clear.
      if (boat === 'laser' && n < 4) {
        for (let i = 0; i < 60 && !await page.locator('#giveWay').isVisible(); i++) await page.clock.runFor(500);
        await expect(page.locator('#giveWay')).toBeVisible();
      } else await page.clock.runFor(5000);
      await film(page, boat, 'rules-' + n++);
      await turn(page, key);
      await waitStep(page, from);
    }
    await film(page, boat, 'rules-6');
    await clean(page);
  });
}
test('holding on into the other boat starts the step over', async ({ page }) => {
  await open(page, 'laser');
  await lesson(page, 'rules');
  await page.locator('#lessonNext').click();
  const from = await step(page);
  let told = '';
  for (let i = 0; i < 120 && !told; i++) {
    await page.clock.runFor(500);
    const text = await page.locator('#lessonText').textContent();
    if (/Vi prøver igen/.test(text)) told = text;
  }
  expect(told).toContain('stødte sammen');
  await shot(page, 'rules-igen');
  await page.clock.runFor(4000);
  expect(await step(page)).toBe(from);
  await expect(page.locator('#lessonText')).toContainText('Modsatte halse');
  expect(page.errors).toEqual([]);
});

for (const boat of SAILING) {
  test(`${boat}: the gust lesson can be sailed to the end`, async ({ page }) => {
    test.setTimeout(400000);
    await open(page, boat);
    await lesson(page, 'gusts'); await page.clock.runFor(1000); await film(page, boat, 'gusts-1');
    await page.locator('#lessonNext').click(); await page.clock.runFor(500); await film(page, boat, 'gusts-2');
    await waitStep(page, await step(page), 120000);
    await film(page, boat, 'gusts-3');
    let from = await step(page); await press(page, 's', 300); await waitStep(page, from);
    await film(page, boat, 'gusts-4');
    await waitStep(page, await step(page), 120000, async f => { if (!f.puff) await press(page, 'w', 300); });
    expect(await title(page)).toBe('Prøv selv');
    await film(page, boat, 'gusts-5');
    let eased = false;
    await waitStep(page, await step(page), 200000, async f => {
      if (f.puff && !eased) { await press(page, 's', 300); eased = true; } else if (!f.puff && eased) { await press(page, 'w', 300); eased = false; }
    });
    await film(page, boat, 'gusts-6');
    await clean(page);
  });
}

test('in the gust lesson the game itself warns of a puff on its way', async ({ page }) => {
  test.setTimeout(300000);
  await open(page, 'laser');
  await page.evaluate(() => { window.told = []; new MutationObserver(() => told.push(document.querySelector('#toast').textContent))
    .observe(document.querySelector('#toast'), { childList: true, subtree: true, characterData: true }); });
  await lesson(page, 'gusts');
  for (let i = 0; i < 150 && !(await page.evaluate(() => told.join())).includes('Pust på vej'); i++) await page.clock.runFor(1000);
  expect(await page.evaluate(() => told.join())).toContain('Pust på vej');
  await shot(page, 'gusts-besked');
});
