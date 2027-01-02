'use strict';
// In the game: a drill is chosen in the menu, sailed to its goal and rated. The
// boat is moved to the goal by hand here; the rules and the lines are the game's.
const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;

async function open(page, boat) {
  page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 840 }); await page.clock.install(); await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(id => { document.querySelector('#boatPicker [data-boat="' + id + '"]').click(); }, boat);
  await page.locator('#startButton').click();
  await page.waitForFunction(() => SAILING_GAME.state.time > .15);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
}
const choose = async (page, id) => {
  await page.locator('#preferencesButton').click();
  await page.locator('#drillsButton').click();
  await page.locator('[data-drill="' + id + '"]').click();
  await expect(page.locator('#drillCard')).toBeVisible();
  await page.clock.runFor(1500);
};
// Lies her at a place, at rest.
const lay = (page, spot) => page.evaluate(s => Object.assign(SAILING_GAME.state, { x: s.x, y: s.y, theta: s.theta ?? SAILING_GAME.state.theta, vx: 0, vy: 0, omega: 0 }), spot);
const alongside = page => page.evaluate(() => {
  const q = TackDrills.QUAY, off = SailingBoats.get(SAILING_GAME.state.boatId).beam / 2 + .5;
  return { x: q.x + q.out[0] * off, y: q.y + q.out[1] * off, theta: Math.atan2(q.along[1], q.along[0]) };
});
const rated = async page => {
  await expect(page.locator('#drillResult')).toBeVisible();
  await expect(page.locator('#drillStars')).toHaveText(/^★{1,3}☆{0,2}$/);
  await expect(page.locator('#drillResult dl')).toContainText('Din bedste');
};
const stopped = page => page.locator('text=Spillet måtte stoppe');

for (const boat of ['yacht', 'rib']) {
  test(`${boat}: the three drills can be done and are rated`, async ({ page }) => {
    test.setTimeout(300000);
    await open(page, boat);
    const weather = await page.evaluate(() => [SAILING_GAME.env.speed, SAILING_GAME.env.helmHold, SAILING_GAME.env.shelter]);
    await choose(page, 'castoff');
    // She lies fast, and the clock waits for the sailor.
    await page.clock.runFor(3000);
    expect(await page.evaluate(() => [SAILING_GAME.state.gear.berth.phase, TackDrills.now.run.began])).toEqual(['fast', null]);
    await page.evaluate(() => TackGear.order('berth', null));
    await page.clock.runFor(4000);
    await lay(page, await page.evaluate(() => TackDrills.DRILLS[1].spot));
    await page.clock.runFor(500);
    await rated(page);
    await expect(page.locator('#drillResult h2')).toHaveText('Godt kastet los');
    await page.locator('#drillNext').click();
    // The buoy comes after casting off.
    await expect(page.locator('#drillCard h3')).toHaveText('3 · Saml en bøje op');
    await expect(page.locator('#drillTake')).toBeDisabled();
    await page.evaluate(() => TackGear.order('bow', 1));
    const near = await page.evaluate(() => {
      const s = SAILING_GAME.state, b = SailingGear.buoys[0], p = SailPhysics.bodyPoint(s, SailingGear.bowPoint(SailingBoats.get(s.boatId)));
      return { x: s.x + b.x - p.x + Math.cos(s.theta) * -2, y: s.y + b.y - p.y + Math.sin(s.theta) * -2 };
    });
    await page.evaluate(() => TackGear.order('bow', null));
    await lay(page, near); await page.clock.runFor(300);
    await expect(page.locator('#drillTake')).toBeEnabled();
    await page.locator('#drillTake').click(); await page.clock.runFor(300);
    await rated(page);
    await expect(page.locator('#drillResult h2')).toHaveText('Bøjen er taget');
    await page.locator('#drillNext').click();
    await expect(page.locator('#drillCard h3')).toHaveText('1 · Læg til ved broen');
    await page.clock.runFor(1000);
    await lay(page, await alongside(page));
    await page.evaluate(() => TackGear.order('berth', true));
    for (let i = 0; i < 80 && !await page.locator('#drillResult').isVisible(); i++) await page.clock.runFor(1000);
    await rated(page);
    await expect(page.locator('#drillResult dl')).toContainText('2 af 2');
    await page.locator('#drillResult .close').click();
    expect(await page.evaluate(() => [SAILING_GAME.env.speed, SAILING_GAME.env.helmHold, SAILING_GAME.env.shelter])).toEqual(weather);
    expect(Object.keys(await page.evaluate(() => JSON.parse(localStorage.getItem('tack.havn')))).length).toBe(3);
    await expect(stopped(page)).toBeHidden();
    expect(page.errors).toEqual([]);
  });
}

test('every boat that moves under power starts every drill and lies fast at the quay', async ({ page }) => {
  test.setTimeout(900000);
  await open(page, 'yacht');
  const boats = await page.evaluate(() => [...new Set([...document.querySelectorAll('#boatPicker [data-boat]')].map(b => b.dataset.boat))]
    .filter(id => TackDrills.eligible(SailingBoats.get(id), SailingGear.list(id))));
  expect(boats.length).toBeGreaterThan(10);
  const bad = [];
  for (const boat of boats) {
    await page.evaluate(id => document.querySelector('#boatPicker [data-boat="' + id + '"]').click(), boat);
    await page.clock.runFor(800);
    for (const id of ['berth', 'castoff', 'buoy']) {
      await page.evaluate(id => TackDrills.now.start(id), id);
      await page.clock.runFor(3000);
      const now = await page.evaluate(() => { const s = SAILING_GAME.state, r = TackDrills.now.run; return { on: !!r, bumps: r?.bumps, ground: !!s.ground?.contact, phase: s.gear?.berth?.phase, off: r && Math.hypot(s.x - r.drill.start.x, s.y - r.drill.start.y), speed: Math.hypot(s.vx, s.vy) }; });
      if (!now.on || now.bumps || now.ground || id === 'castoff' && (now.phase !== 'fast' || now.speed > .3) || id !== 'castoff' && now.off > 6) bad.push(boat + ' ' + id + ' ' + JSON.stringify(now));
    }
  }
  expect(bad).toEqual([]);
  await expect(stopped(page)).toBeHidden();
  expect(page.errors).toEqual([]);
});

test('a sailing boat without an engine is told to choose another', async ({ page }) => {
  await open(page, 'laser');
  await page.locator('#preferencesButton').click(); await page.locator('#drillsButton').click();
  await expect(page.locator('#drillList button')).toHaveCount(3);
  await page.locator('[data-drill="berth"]').click();
  await expect(page.locator('#drillCard')).toBeHidden();
  await expect(page.locator('#toast')).toContainText('motorbåd');
});

test('a lesson ends a drill, and the player keeps their own weather', async ({ page }) => {
  await open(page, 'yacht');
  const speed = await page.evaluate(() => SAILING_GAME.env.speed);
  await choose(page, 'berth');
  await page.evaluate(() => TackLessons.now.start('telltails'));
  await page.clock.runFor(1000);
  await expect(page.locator('#drillCard')).toBeHidden();
  await expect(page.locator('#lessonCard')).toBeVisible();
  expect(await page.evaluate(() => SAILING_GAME.env.speed)).toBe(5);
  await page.locator('#lessonClose').click();
  expect(await page.evaluate(() => SAILING_GAME.env.speed)).toBe(speed);
  expect(page.errors).toEqual([]);
});
