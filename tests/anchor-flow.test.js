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

// Every boat with an anchor, and the windsurfer is the one without.
const ANCHORED = ['laser', 'optimist', 'skiff', '29er', 'dinghy', 'yacht', 'ac75', 'ac72', 'longship', 'ferry', 'rib', 'jetski', 'mahogni', 'gummi', 'minijet', 'speedboat'];
// At rest off Faaborg on whichever boat is chosen now, in 4 to 8 m of water: the
// smallest anchors do not reach the bottom in 13.
async function change(page, boat) {
  await page.evaluate(b => document.querySelector(`[data-boat="${b}"]`).click(), boat);
  await page.waitForFunction(b => SAILING_GAME.state.boatId === b, boat);
  await page.evaluate(() => {
    const { state, env } = SAILING_GAME, P = SailPhysics;
    // A skiff left to herself can blow over before the keys are pressed.
    env.speed = 0;
    // The ferry begins made fast at the quay, where she cannot anchor.
    if (state.motor?.moored) Object.assign(state.motor, { moored: null, moorOrder: false, ramp: 0, rampOrder: 0 });
    let y = -140; while (y < 0 && -SailingWorld.heightAt(133, y) > 7) y++;
    Object.assign(state, P.createState({ boatId: state.boatId, x: 133, y, time: state.time, theta: 2.1, vx: 0, vy: 0, sheet: 0 }, env));
    SailingWeather.initialize(state, env);
  });
  await page.clock.runFor(700);
  const depth = (await anchor(page)).depth;
  expect(depth, boat + ' depth').toBeGreaterThan(3); expect(depth, boat + ' depth').toBeLessThan(9);
}
const ordered = page => page.evaluate(() => !!TackGear.command.anchor);
// The anchor stowed at once, for the next try.
const stow = async page => { await page.evaluate(() => { TackGear.order('anchor', null); TackGear.order('rode', null); delete SAILING_GAME.state.gear; }); await page.clock.runFor(100); };

test('every boat with an anchor has its button in the bar, whole or narrow, and lets go with R and with H and 5', async ({ page }) => {
  test.setTimeout(600000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await sail(page, 'yacht', '');
  const own = page.locator('#gearDials [data-dial=anchor]'), slim = page.locator('.slim-anchor'), fold = page.locator('#gearFold');
  for (const boat of ANCHORED) {
    await change(page, boat);
    await expect(fold, boat).toBeHidden();
    await expect(own, boat).toBeVisible(); await expect(own.locator('kbd'), boat).toHaveText('R');
    // Y is no longer the anchor's, and 5 alone does not reach it.
    for (const key of ['KeyY', 'Digit5']) await page.keyboard.press(key);
    await page.clock.runFor(100); expect(await ordered(page), boat + ' Y').toBe(false);
    await page.keyboard.press('KeyR'); await page.clock.runFor(300);
    expect(await ordered(page), boat + ' R').toBe(true);
    await stow(page);
    await page.keyboard.press('KeyH'); await expect(fold, boat).toHaveAttribute('aria-label', 'Havn');
    await page.keyboard.press('Digit5'); await page.clock.runFor(300);
    expect(await ordered(page), boat + ' H 5').toBe(true);
    await page.keyboard.press('Escape');
    await stow(page);
    await page.locator('#dockToggle').click(); await page.clock.runFor(200);
    await expect(slim, boat + ' narrow').toBeVisible();
    await slim.click(); await page.clock.runFor(300);
    expect(await ordered(page), boat + ' narrow').toBe(true);
    await expect(page.locator('.anchor-controls .anchor-go'), boat).toBeVisible();
    await page.keyboard.press('Escape'); await expect(fold, boat).toBeHidden();
    await stow(page);
    for (let i = 0; i < 2; i++) await page.locator('#dockToggle').click();
    await page.clock.runFor(200);
  }
  await change(page, 'windsurfer');
  await expect(own).toHaveCount(0);
  await page.locator('#dockToggle').click(); await page.clock.runFor(200);
  await expect(slim).toBeHidden();
  expect(errors).toEqual([]);
});

test('R lets go, stops and hauls in; it restarts nothing, and Start forfra is in the menu', async ({ page }) => {
  test.setTimeout(400000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await sail(page, 'yacht', '');
  const time = () => page.evaluate(() => SAILING_GAME.state.time), before = await time();
  await page.keyboard.press('KeyR'); await page.clock.runFor(14000);
  expect(await ordered(page)).toBe(true); expect(await time()).toBeGreaterThan(before + 10);
  await page.keyboard.press('KeyR'); await page.clock.runFor(500);
  const held = (await anchor(page)).rode;
  await page.clock.runFor(5000); expect(Math.abs((await anchor(page)).rode - held)).toBeLessThan(.6);
  await page.keyboard.press('KeyR'); await page.clock.runFor(45000);
  expect((await anchor(page)).phase).toBe('stowed');
  // R also reaches the anchor with Havn open and with a sail menu open.
  for (const group of ['KeyH', 'KeyF']) {
    await page.keyboard.press(group); await page.keyboard.press('KeyR'); await page.clock.runFor(300);
    expect(await ordered(page), group).toBe(true);
    await page.keyboard.press('Escape'); await stow(page);
  }
  await page.locator('#preferencesButton').click();
  await expect(page.locator('#restartButton')).toBeVisible(); await expect(page.locator('#restartButton')).toHaveText('Start forfra');
  const running = await time(); await page.locator('#restartButton').click(); await page.clock.runFor(200);
  expect(await time()).toBeLessThan(running);
  if (await page.locator('#settings').isVisible()) await page.keyboard.press('Escape');
  // Under engine the buoy shows 5, but not while Havn is open and 5 is the anchor's.
  await page.keyboard.press('KeyM'); await page.clock.runFor(4000);
  const buoy = page.locator('#gearDials [data-dial=mooring] kbd');
  await expect(buoy).toBeVisible();
  await page.keyboard.press('KeyH'); await page.clock.runFor(200); await expect(buoy).toBeHidden();
  await expect(page.locator('#gearFold [data-tool=mooring]')).not.toHaveAttribute('title', /\(5\)/);
  await page.keyboard.press('KeyH'); await page.clock.runFor(200); await expect(buoy).toBeVisible();
  expect(errors).toEqual([]);
});

test('by the trailer 5 is the line, but with Havn open it is the anchor', async ({ page }) => {
  test.setTimeout(400000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await sail(page, 'rib', '');
  await page.evaluate(() => {
    const s = SAILING_GAME.state; SailingTow.begin(s, s.boatId, { place: { u: 25, v: 0, turn: 0 } });
    Object.assign(s.tow, { aboard: true, lashed: false }); s.tow.strap.on = false;
  });
  await page.clock.runFor(500);
  const line = () => page.evaluate(() => SAILING_GAME.state.tow.line.on), was = await line();
  await page.keyboard.press('KeyH'); await expect(page.locator('#gearFold')).toBeVisible();
  await page.keyboard.press('Digit5'); await page.clock.runFor(1500);
  expect(await line()).toBe(was);
  // The anchor got the key: it is let go, or it says why it cannot be.
  if (!await ordered(page)) await expect(page.locator('#toast')).toContainText(/anker|ankre|Fortøjet/i);
  await page.keyboard.press('Escape'); await page.keyboard.press('Digit5'); await page.clock.runFor(1500);
  expect(await line()).toBe(!was);
  expect(errors).toEqual([]);
});

test.describe('on a phone with the whole bar', () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  test('a boat under sail has the anchor beside Mere, for a finger', async ({ page }) => {
    test.setTimeout(400000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await sail(page, 'laser', '');
    const button = page.locator('.dock-anchor'), more = page.locator('#dockMore');
    for (const boat of ['laser', 'yacht', 'ac75']) {
      await change(page, boat); await stow(page);
      for (const size of [{ width: 390, height: 800 }, { width: 844, height: 390 }]) {
        await page.setViewportSize(size); await page.clock.runFor(400);
        const where = boat + ' ' + size.width;
        await expect(button, where).toBeVisible();
        const box = await button.boundingBox(), next = await more.boundingBox();
        expect(box.width, where).toBeGreaterThanOrEqual(44); expect(box.height, where).toBeGreaterThanOrEqual(44);
        expect(box.x, where).toBeGreaterThanOrEqual(0); expect(box.x + box.width, where).toBeLessThanOrEqual(next.x);
        // Nothing of the readings lies under it.
        for (const id of ['#speed', '#compactWindSpeed', '#compactHeading']) {
          const b = await page.locator(id).boundingBox();
          expect(b.x + b.width <= box.x || b.x >= box.x + box.width || b.y + b.height <= box.y || b.y >= box.y + box.height, where + ' ' + id).toBe(true);
        }
      }
      await page.setViewportSize({ width: 390, height: 800 }); await page.clock.runFor(400);
      await button.tap(); await page.clock.runFor(300);
      expect(await ordered(page), boat).toBe(true);
      await page.locator('#gearFold .gear-close').tap(); await stow(page);
      // With Mere open the dial is there, and the button beside it is away.
      await more.tap(); await page.clock.runFor(200);
      await expect(page.locator('#gearDials [data-dial=anchor]'), boat).toBeVisible(); await expect(button, boat).toBeHidden();
      await more.tap(); await page.clock.runFor(200);
    }
    expect(errors).toEqual([]);
  });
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
