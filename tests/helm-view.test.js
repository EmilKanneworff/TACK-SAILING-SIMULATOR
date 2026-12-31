'use strict';
// The middle of the dock: the boat from above, the word about the sheet, and
// the four keys. The same on every boat.
const { pressSail } = require('../scripts/browser-setup.cjs');
const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;

async function sail(page, boat, size = { width: 1440, height: 840 }) {
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.errors = errors;
  await page.setViewportSize(size); await page.clock.install(); await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.locator('#quality').evaluate(s => { s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.evaluate(id => { document.querySelector('#boatPicker [data-boat="'+id+'"]').click(); }, boat);
  await page.locator('#startButton').click();
  await page.waitForFunction(() => SAILING_GAME.state.time > .15);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1500));
}
// Flat, open water with the wind at a fixed angle to the bow.
const place = (page, angle, extra = {}) => page.evaluate(([angle, extra]) => {
  const { state, env } = SAILING_GAME, P = SailPhysics, theta = (90 - 200 - angle) * P.DEG;
  Object.assign(env, { speed: 6, direction: 200, gusts: 0, waveHeight: 0, chop: 0, shelter: false, current: 0 });
  Object.assign(state, P.createState({ boatId: state.boatId, x: 0, y: -9500, time: state.time, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta), sheet: .5, crewPose: 2, ...extra }, env), { windClimate: { speed: 6, direction: 200, gusts: 0 } });
}, [angle, extra]);
const word = page => page.locator('#trimWord');
const turned = (page, selector) => page.locator(selector).first().evaluate(n => Number(/rotate\((-?\d+)\)/.exec(n.getAttribute('transform'))[1]));

test('the word leads to a trim that pulls nearly as well as the best', async ({ page }) => {
  test.setTimeout(150000);
  await sail(page, 'laser');
  for (const [angle, first, key] of [[60, 'Hal ind', '#haulKey'], [110, 'Slæk', '#easeKey']]) {
    await place(page, angle);
    await page.locator('#sheetControl').fill(angle < 90 ? '10' : '95'); await page.clock.runFor(2500);
    await expect(word(page)).toHaveText(first);
    await expect(page.locator('.trim-card')).toHaveAttribute('data-trim', key === '#easeKey' ? 'ease' : 'haul');
    // Do as it says, a little at a time, until it is content. For the first few
    // seconds the boom swings out and she gathers way, and the trim moves with it.
    await page.locator('#sea').focus(); let content = 0;
    // The trim is what is tried here, so the heading is held: left to herself she
    // rounds up until the sheet cannot be hauled further, and is told to fall off.
    const hold = () => page.evaluate(angle => Object.assign(SAILING_GAME.state, { theta: (90 - 200 - angle) * SailPhysics.DEG, omega: 0 }), angle);
    for (let i = 0; i < 160 && content < 6; i++) {
      await hold();
      const say = await word(page).textContent(), arrow = { 'Hal ind': 'ArrowUp', 'Slæk': 'ArrowDown', 'Båden krænger · slæk': 'ArrowDown' }[say];
      if (arrow) { await page.keyboard.down(arrow); await page.clock.runFor(i < 12 ? 120 : 40); await page.keyboard.up(arrow); content = 0; } else if (i >= 24) content++;
      await page.clock.runFor(160);
    }
    await expect(word(page)).toHaveText('Rigtigt');
    const { pull, heel } = await page.evaluate(() => {
      const { state, env } = SAILING_GAME, P = SailPhysics, { row } = TackTrimGuide.look(P, state, env, 'main');
      const at = P.trimFromSheet(state.sheet, P.configFor(state)) * 16, i = Math.min(15, Math.floor(at));
      return { pull: (row[i] + (row[i + 1] - row[i]) * (at - i)) / Math.max(...row), heel: Math.abs(state.heel) / P.DEG };
    });
    // Past twenty degrees a dinghy is trimmed for her heel, and less pull is right.
    if (heel < 20) expect(pull, 'at ' + angle).toBeGreaterThan(.7); else expect(pull, 'at ' + angle).toBeGreaterThan(.4);
  }
  expect(page.errors).toEqual([]);
});

test('heeled too far, the word is to ease', async ({ page }) => {
  await sail(page, 'yacht'); await place(page, 50);
  const say = heel => page.evaluate(heel => {
    const { state, env } = SAILING_GAME, view = Object.create(TackHelmView.prototype), P = SailPhysics;
    view.guide = new TackTrimGuide.Guide(P);
    const s = { ...state, heel: -Math.sign(state.wind.awa) * heel * P.DEG };
    let range; for (let i = 0; i < 40; i++) range = view.range(s, env, 'main');
    return view.advice(range, range.over ? (range.from + range.to) / (2 - range.over) : (range.from + range.to) / 2);
  }, heel);
  await page.clock.runFor(500);
  expect(await say(15)).toBe(0); expect(await say(42)).toBe(-1);
});

test('the picture is the boat as she is, and the boom can be dragged', async ({ page }) => {
  await sail(page, 'laser'); await place(page, 100); await page.clock.runFor(1500);
  const read = () => page.evaluate(() => ({ boom: SAILING_GAME.state.boom * 180 / Math.PI, rudder: SAILING_GAME.state.rudder, awa: SAILING_GAME.state.wind.awa * 180 / Math.PI, sheet: SAILING_GAME.sheetDiagnostics.applied }));
  let now = await read();
  expect(Math.abs(await turned(page, '.helm-picture [data-sail=main]') + now.boom)).toBeLessThan(2);
  expect(Math.abs(await turned(page, '.hv-windarm') - now.awa)).toBeLessThan(2);
  await expect(page.locator('#sheetHint')).toHaveText('Træk i bommen');
  // Pull the boom in to the centre line, and then well out to leeward.
  const box = await page.locator('.helm-picture').boundingBox(), side = Math.sign(now.boom), unit = box.width / 124;
  const at = angle => [box.x + box.width / 2 + side * Math.sin(angle * Math.PI / 180) * 44 * unit, box.y + box.height / 2 + (Math.cos(angle * Math.PI / 180) * 44 - 12) * unit];
  await page.mouse.move(...at(30)); await page.mouse.down(); await page.mouse.move(...at(2), { steps: 6 }); await page.mouse.up();
  await page.clock.runFor(3500); now = await read(); expect(now.sheet).toBeGreaterThan(90);
  await expect(page.locator('#sheetHint')).toBeHidden();
  await page.mouse.move(...at(6)); await page.mouse.down(); await page.mouse.move(...at(60), { steps: 6 }); await page.mouse.up();
  await page.clock.runFor(3500); now = await read(); expect(Math.abs(now.boom)).toBeGreaterThan(50); expect(Math.abs(now.boom)).toBeLessThan(68);
  await page.keyboard.down('ArrowRight'); await page.clock.runFor(500);
  expect(Math.sign(await turned(page, '.hv-helm'))).toBe(-1);
  await page.keyboard.up('ArrowRight');
});

test('a sail that is down says so and cannot be trimmed', async ({ page }) => {
  await sail(page, 'yacht'); await place(page, 70); await page.clock.runFor(300);
  await pressSail(page, 'main'); await page.clock.runFor(9000);
  const seen = await page.evaluate(() => [...document.querySelectorAll('.helm-picture [data-sail]')].filter(n => n.style.display !== 'none').map(n => n.dataset.sail));
  expect(seen).toEqual(['jib']);
  await pressSail(page, 'jib'); await page.clock.runFor(9000);
  await expect(word(page)).toHaveText(/^(Storsejl nede|Fok rullet ind)$/); await expect(page.locator('#haulKey')).toBeDisabled();
});

test('sail or engine, every boat has the same keys in the same places', async ({ page }) => {
  test.setTimeout(120000);
  await sail(page, 'laser');
  const places = () => page.evaluate(() => ['haulKey', 'steerLeftKey', 'easeKey', 'steerRightKey'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.x, r.width, r.height].map(Math.round); }));
  const first = await places();
  for (const boat of ['dinghy', 'yacht', 'ac75', 'ac72', 'ferry']) {
    await page.evaluate(id => document.querySelector('[data-boat="' + id + '"]').click(), boat); await page.clock.runFor(400);
    expect(await places(), boat).toEqual(first);
    if (boat === 'dinghy' || boat === 'yacht') {
      await page.locator('#sea').focus(); for (const key of ['KeyM', 'Digit4', 'Escape']) await page.keyboard.press(key); await page.clock.runFor(400);
      expect(await places(), boat + ' under engine').toEqual(first);
    }
  }
  expect(page.errors).toEqual([]);
});

test('under engine the same keys give power, one notch for a tap, and the arrow shows the propeller', async ({ page }) => {
  test.setTimeout(90000);
  await sail(page, 'yacht'); await place(page, 70); for (const key of ['KeyM', 'Digit4', 'Escape']) await page.keyboard.press(key); await page.clock.runFor(4000);
  const order = () => page.evaluate(() => TackGear.command.engine);
  await expect(page.locator('#engineOrder')).toContainText('Neutral'); await expect(word(page)).toBeHidden();
  // Below three per cent the lever is still in neutral.
  for (let i = 0; i < 2; i++) { await page.locator('#haulKey').click(); await page.clock.runFor(100); }
  expect(await order()).toBeGreaterThan(.03); expect(await order()).toBeLessThan(.08);
  const box = await page.locator('#haulKey').boundingBox();
  await page.mouse.move(box.x + 8, box.y + 8); await page.mouse.down(); await page.clock.runFor(700); await page.mouse.up(); await page.clock.runFor(5000);
  expect(await order()).toBeGreaterThan(.4); await expect(page.locator('#engineOrder')).toContainText('Frem');
  await expect(page.locator('.hv-push')).toHaveAttribute('d', /V-/); await expect(page.locator('.hv-push')).not.toHaveClass(/astern/);
  await page.locator('#engineLever .lever-stop').click(); await page.clock.runFor(100); expect(await order()).toBe(0);
  await page.keyboard.down('ArrowDown'); await page.clock.runFor(700); await page.keyboard.up('ArrowDown'); await page.clock.runFor(7000);
  await expect(page.locator('.hv-push')).toHaveClass(/astern/);
});

test.describe('on a phone', () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const boat of ['yacht', 'ferry']) for (const [width, height] of [[390, 844], [320, 600], [844, 390], [667, 340]]) test('two keys for each thumb at ' + width + ', ' + boat, async ({ page }) => {
    await sail(page, boat, { width, height });
    const box = async id => page.locator(id).boundingBox(), dock = await box('#sailingDock');
    const [left, right, haul, ease] = await Promise.all(['#steerLeftKey', '#steerRightKey', '#haulKey', '#easeKey'].map(box));
    for (const key of [left, right, haul, ease]) { expect(key.width).toBeGreaterThanOrEqual(44); expect(key.height).toBeGreaterThanOrEqual(60); expect(key.y).toBe(left.y); expect(key.y + key.height).toBeLessThanOrEqual(height); }
    expect(left.x).toBeLessThan(right.x); expect(right.x + right.width).toBeLessThan(haul.x); expect(haul.x).toBeLessThan(ease.x);
    expect(dock.height / height, boat).toBeLessThan(width > height ? .43 : boat === 'ferry' ? .46 : .37);
    await expect(page.locator('#haulKey')).toContainText(boat === 'ferry' ? 'Frem' : 'Hal ind');
    // With the dock put away the keys are still there.
    for (let i = 0; i < 2; i++) await page.locator('#dockToggle').tap();
    await expect(page.locator('#haulKey')).toBeVisible(); await expect(page.locator('#speedCard')).toBeHidden();
    expect(page.errors).toEqual([]);
  });
});
