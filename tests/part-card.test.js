'use strict';
// The boat itself as the control panel: each part lights up under the mouse,
// a press opens its card, and the card does what it says.
const { introOption } = require('../scripts/browser-setup.cjs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader'] } });

// What a press on each part offers. A dock tool in the card stands as its id.
const SHEET = ['Slæk', 'Hal ind'], PILOT = ['Hold kurs', 'Hold vindvinkel', 'Slå fra'], HELM = ['Bagbord', 'Styrbord', 'Sejl ligeud'],
  REEF = ['Fuldt sejl', 'Ét reb', 'To reb'], LEVER = ['Bak', 'Frem', 'Neutral', 'Brems'], ANCHOR = ['Kast ankeret', 'Hal 5 m ind', 'Giv 5 m line'],
  CREW = ['Bagbord', 'Styrbord', 'Agter', 'Frem'], BERTH = ['Fortøj ved broen'];
const PARTS = {
  laser: { main: ['Rul storsejlet ind', ...REEF, ...SHEET, 'vang', 'release'], vang: [], board: ['Nede', 'Halvt', 'Oppe'], rudder: ['Løft roret op', ...HELM],
    anchor: ANCHOR, berth: BERTH, crew: ['Inde', 'Kant', 'Hæng', ...CREW] },
  dinghy: { main: ['Tag storsejlet ned', ...REEF, ...SHEET, 'vang', 'traveller', 'release'], jib: ['Rul fokken ind', ...SHEET, 'release', 'heaveTo'],
    gennaker: ['Sæt gennakeren', ...SHEET], vang: [], traveller: [], rudder: HELM, engine: ['Start motoren, og tag sejlene ned'], anchor: ANCHOR, berth: [...BERTH, 'Sæt fendere ud'], crew: CREW, fenders: ['Sæt fendere ud'] },
  yacht: { main: ['Tag storsejlet ned', ...REEF, ...SHEET, 'vang', 'traveller', 'preventer', 'release'], jib: ['Rul fokken ind', ...SHEET, 'release', 'heaveTo'],
    bag: ['Sæt Code 0', 'Sæt gennakeren', 'Sæt spileren'], vang: [], traveller: [], rudder: HELM, pilot: [...PILOT, ...HELM], engine: ['Start motoren, og tag sejlene ned'],
    anchor: ANCHOR, berth: [...BERTH, 'Gør fast ved bøjen', 'Sæt fendere ud'], crew: CREW, fenders: ['Sæt fendere ud'] },
  ac75: { main: ['Tag storsejlet ned', ...SHEET, 'release'], jib: ['Rul fokken ind', ...SHEET, 'release'], foils: [], rudder: HELM, anchor: ANCHOR, berth: BERTH, crew: CREW },
  ac72: { main: [...SHEET, 'release'], jib: ['Rul fokken ind', ...SHEET, 'release'], foils: [], rudder: HELM, anchor: ANCHOR, berth: BERTH, crew: CREW },
  ferry: { ramp: ['Hæv rampe'], bridge: [...LEVER, 'Lanterner', 'Projektør', 'Horn', ...PILOT], motor: LEVER, searchlight: ['Tænd projektør'], lights: ['Tænd lanterner'],
    horn: ['Hold nede for at give lyd'], thruster: ['Stævn mod bagbord', 'Stævn mod styrbord'], moor: ['Kast los'], anchor: ANCHOR, fenders: ['Sæt fendere ud'] }
};
const errors = [];
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', e => errors.push(e.message)); });
test.afterEach(() => expect(errors).toEqual([]));

async function sail(page, boat) {
  await page.clock.install();
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME && window.TackGear);
  await page.locator('#quality').evaluate(s => { s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await (await introOption(page, '#introBoat')).selectOption(boat);
  await page.click('#startButton');
  // The ferry lies at its berth, with the ramp down.
  if (boat === 'ferry') await page.clock.runFor(700); else await openWater(page);
  // From here time only passes when the test says so. On a busy machine the
  // sail had moved on between finding a part and pressing it.
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1500));
}
async function openWater(page, { twa = 60, speed = 5, vx = 2 } = {}) {
  await page.evaluate(({ twa, speed, vx }) => {
    const { state, env } = SAILING_GAME, P = SailPhysics, theta = (90 - twa) * P.DEG;
    Object.assign(env, { speed, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false });
    Object.assign(state, P.createState({ boatId: state.boatId, x: 0, y: -5000, time: state.time, theta,
      vx: vx * Math.cos(theta), vy: vx * Math.sin(theta), sheet: .5 }, env));
    SailingWeather.initialize(state, env);
  }, { twa, speed, vx });
  await page.clock.runFor(700);
}
const orders = page => page.evaluate(() => ({ ...TackGear.command }));
const card = page => page.locator('#gearFold.part-card');
const act = (page, name) => card(page).getByRole('button', { name, exact: true });
// A point on the screen where the mouse, or a finger, takes hold of the part.
const find = (page, part, reach = 14) => page.evaluate(({ part, reach }) => {
  // Not the very edge of it: the boat moves a little before the press lands.
  const { scene } = SAILING_GAME, at = TackPartGrips.locate(scene, part), hits = [], on = (x, y) => SailingGearView.pick(scene, x, y, reach) === part;
  if (at) for (let y = Math.max(4, at.y - 260); y < Math.min(innerHeight, at.y + 260); y += 6) for (let x = Math.max(4, at.x - 260); x < Math.min(innerWidth, at.x + 260); x += 6)
    if (document.elementFromPoint(x, y) === scene.canvas && on(x, y) && [[4, 0], [-4, 0], [0, 4], [0, -4]].filter(([u, v]) => on(x + u, y + v)).length > 2) hits.push({ x, y, d: Math.hypot(x - at.x, y - at.y) });
  return hits.sort((a, b) => a.d - b.d)[0] || null;
}, { part, reach });
// Some parts are hidden behind a sail or the hull. Then the player takes
// another view of the boat.
async function press(page, part, touch) {
  for (let turn = 0; turn < 14; turn++) {
    const at = await find(page, part, touch ? 24 : 14);
    if (at) { await (touch ? page.touchscreen.tap(at.x, at.y) : page.mouse.click(at.x, at.y)); await page.clock.runFor(100); if (await card(page).isVisible()) return true; }
    else { await page.keyboard.press('KeyC'); await page.clock.runFor(400); }
  }
  return false;
}

const reach = async (page, part) => expect(await press(page, part), part + ' can be reached').toBe(true);

// Names that lie over another name, a button or the steering keys, or outside.
const crowded = page => page.locator('#partMap .part-label').evaluateAll(all => {
  const box = e => e.getBoundingClientRect(), over = (a, b) => b.height && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const others = [...document.querySelectorAll('#hud .tools button,#steerLeftKey,#steerRightKey,#touchHaul,#touchEase,#courseCard')].map(box), boxes = all.map(box);
  return boxes.flatMap((a, i) => a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight || others.some(b => over(a, b)) || boxes.some((b, j) => j > i && over(a, b)) ? [all[i].textContent] : []);
});

for (const boat of Object.keys(PARTS)) test(boat + ': a press on each part opens everything it can do', async ({ page }) => {
  test.setTimeout(180000);
  await sail(page, boat);
  const before = await orders(page);
  for (const [part, wanted] of Object.entries(PARTS[boat])) {
    // One extra sail has the bag to itself.
    const place = part === 'gennaker' ? 'bag' : part;
    expect(await press(page, place), boat + ' ' + part + ' can be reached').toBe(true);
    await expect(card(page), boat + ' ' + part).toHaveAttribute('data-part', part);
    const about = await card(page).evaluate(fold => ({ name: fold.getAttribute('aria-label'), box: fold.getBoundingClientRect().toJSON(), dock: document.getElementById('sailingDock').getBoundingClientRect().top,
      buttons: [...fold.querySelectorAll('button')].map(b => b.dataset.tool || b.querySelector('span')?.textContent || b.textContent),
      nameless: [...fold.querySelectorAll('button,input')].filter(b => !(b.getAttribute('aria-label') || b.textContent).trim()).length }));
    expect(about.name, part).toMatch(/\S/); expect(about.nameless, part).toBe(0);
    for (const name of wanted) expect(about.buttons, boat + ' ' + part).toContain(name);
    expect(about.box.left).toBeGreaterThanOrEqual(0); expect(about.box.top).toBeGreaterThanOrEqual(0); expect(about.box.right).toBeLessThanOrEqual(1280);
    expect(about.box.bottom, part + ' clear of the dock').toBeLessThanOrEqual(about.dock);
    await page.keyboard.press('Escape'); await expect(card(page)).toBeHidden();
  }
  expect(await orders(page), 'a press alone gives no order').toEqual(before);
});

test('a card closes again, and a drag on the sea never opens one', async ({ page }) => {
  await sail(page, 'laser');
  // The sail swings out at first, so the mouse goes after it.
  let at;
  await expect(async () => {
    at = await find(page, 'main'); await page.mouse.move(at.x, at.y); await page.clock.runFor(100);
    await expect(page.locator('.part-tip')).toContainText('Storsejl', { timeout: 200 });
  }).toPass({ timeout: 20000 });
  await page.mouse.down(); await page.mouse.move(at.x + 60, at.y, { steps: 4 }); await page.mouse.up();
  await expect(card(page)).toBeHidden();
  await reach(page, 'main'); await expect(card(page)).toBeVisible();
  await card(page).getByRole('button', { name: 'Luk' }).click(); await expect(card(page)).toBeHidden();
  await reach(page, 'main'); await expect(card(page)).toBeVisible();
  // Open water beside the boat. The card stays while the view is turned.
  const water = { x: 60, y: 420 }; expect(await page.evaluate(({ x, y }) => SailingGearView.pick(SAILING_GAME.scene, x, y, 14) || null, water)).toBeNull();
  await page.mouse.move(water.x, water.y); await page.mouse.down(); await page.mouse.move(water.x + 40, water.y, { steps: 3 }); await page.mouse.up();
  await expect(card(page)).toBeVisible();
  await page.mouse.click(water.x, water.y); await expect(card(page)).toBeHidden();
  // The keys steer the boat all the time.
  await reach(page, 'rudder');
  await page.keyboard.down('ArrowLeft'); await page.clock.runFor(400); await page.keyboard.up('ArrowLeft');
  expect(await page.evaluate(() => SAILING_GAME.state.helmTarget ?? SAILING_GAME.state.rudder)).not.toBe(0);
});

test('sails: down, up, reef, sheet and which one the keys hold', async ({ page }) => {
  test.setTimeout(120000);
  await sail(page, 'yacht');
  const sheet = page.locator('#part-sheet');
  await reach(page, 'jib');
  await sheet.fill('80'); await page.clock.runFor(200);
  await expect(page.locator('#sheetControl')).not.toHaveValue('80');
  await act(page, /^Styr dette sejl/).click(); await page.clock.runFor(200);
  await expect(act(page, /^Styres nu/)).toHaveAttribute('aria-pressed', 'true');
  // The crew hauls it in over a few seconds.
  await page.clock.runFor(4000);
  await expect(page.locator('#sheetControl')).toHaveValue(/^(79|80|81)/);
  await act(page, 'Rul fokken ind').click(); await page.clock.runFor(9000);
  await expect(act(page, 'Rul fokken ud')).toBeVisible();
  await page.keyboard.press('Escape');
  // Rolled in it is found on the forestay.
  await reach(page, 'jib');
  await act(page, 'Rul fokken ud').click(); await page.keyboard.press('Escape');

  await reach(page, 'main');
  await act(page, 'Ét reb').click(); await page.clock.runFor(200);
  await expect(page.locator('#reefSetting')).toHaveValue('1'); await expect(act(page, 'Ét reb')).toHaveAttribute('aria-pressed', 'true');
  await act(page, 'Tag storsejlet ned').click(); await page.clock.runFor(12000); await page.keyboard.press('Escape');
  // A lowered mainsail is set again from the boom.
  await reach(page, 'main');
  await act(page, 'Sæt storsejlet').click(); await page.clock.runFor(300);
  await expect(act(page, 'Tag storsejlet ned')).toBeVisible(); await page.keyboard.press('Escape');

  await openWater(page, { twa: 120, speed: 5 });
  await reach(page, 'bag'); await act(page, 'Sæt gennakeren').click(); await page.clock.runFor(200);
  await expect(act(page, 'Tag gennakeren ned')).toBeVisible(); await page.clock.runFor(9000);
  await page.keyboard.press('Escape');
  await reach(page, 'gennaker');
  await expect(card(page)).toHaveAttribute('data-part', 'gennaker'); await act(page, 'Tag gennakeren ned').click(); await page.clock.runFor(200);
  await expect(act(page, 'Sæt gennakeren')).toBeVisible();
});

test('gear, helm and crew answer from their cards', async ({ page }) => {
  test.setTimeout(120000);
  await sail(page, 'laser');
  await reach(page, 'main');
  await card(page).locator('[data-tool=vang]').click(); await page.locator('#gear-vang').fill('90'); await page.clock.runFor(100);
  expect((await orders(page)).vang).toBeCloseTo(.9);
  await page.keyboard.press('Escape'); await reach(page, 'board');
  await act(page, 'Oppe').click(); await page.clock.runFor(100);
  expect((await orders(page)).board).toBe(0); await expect(act(page, 'Oppe')).toHaveAttribute('aria-pressed', 'true');
  await act(page, 'Nede').click(); await page.keyboard.press('Escape');
  await reach(page, 'crew'); await act(page, /^Hæng/).click(); await page.clock.runFor(100);
  await expect(page.locator('#pose3')).toHaveAttribute('aria-pressed', 'true'); await expect(act(page, /^Hæng/)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');

  // Too fast to anchor: the button says so, and nothing is let go.
  await reach(page, 'anchor'); await expect(act(page, /^Kast ankeret/)).toHaveAttribute('aria-disabled', 'true');
  await expect(card(page)).toContainText('For høj fart'); await act(page, /^Kast ankeret/).click({ force: true });
  await expect(page.locator('#toast')).toContainText('For høj fart'); expect((await orders(page)).anchor).toBeUndefined();
  await page.keyboard.press('Escape');

  // A helm button that is held when the card goes away is let go.
  await reach(page, 'rudder');
  const box = await act(page, /^Styrbord/).boundingBox(); await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await page.clock.runFor(400);
  const turned = await page.evaluate(() => SAILING_GAME.state.helmTarget ?? SAILING_GAME.state.rudder); expect(Math.abs(turned)).toBeGreaterThan(0);
  await page.keyboard.press('Escape'); await page.clock.runFor(200);
  const left = await page.evaluate(() => SAILING_GAME.state.helmTarget ?? SAILING_GAME.state.rudder); await page.clock.runFor(600);
  expect(Math.abs(await page.evaluate(() => SAILING_GAME.state.helmTarget ?? SAILING_GAME.state.rudder))).toBeLessThanOrEqual(Math.abs(left) + .001);
  await page.mouse.up();
});

test('the ferry: ramp, lights, lever and a button held down', async ({ page }) => {
  test.setTimeout(120000);
  await sail(page, 'ferry');
  const order = name => page.locator(`#ferryBridge [data-toggle=${name}], [data-toggle=${name}]`).first();
  await reach(page, 'lights'); await act(page, /^Tænd lanterner/).click(); await page.clock.runFor(300);
  await expect(order('lights')).toHaveAttribute('aria-pressed', 'true'); await expect(act(page, /^Sluk lanterner/)).toBeVisible();
  await page.keyboard.press('Escape'); await reach(page, 'motor');
  await page.locator('#part-throttle').fill('40'); await page.clock.runFor(300);
  await expect(page.locator('#bridgeOrder')).toContainText('40'); await act(page, /^Neutral/).click(); await page.clock.runFor(100);
  await expect(page.locator('#bridgeOrder')).toContainText('Neutral');
  await page.keyboard.press('Escape'); await reach(page, 'thruster');
  const box = await act(page, /^Stævn mod bagbord/).boundingBox(); await page.mouse.move(box.x + 20, box.y + 15); await page.mouse.down(); await page.clock.runFor(300);
  await expect(page.locator('[data-hold=KeyE]')).toHaveClass(/input-active/);
  await page.keyboard.press('Escape'); await page.clock.runFor(100); await page.mouse.up();
  await expect(page.locator('[data-hold=KeyE]')).not.toHaveClass(/input-active/);
});

test('all the names at once, with the keyboard alone', async ({ page }) => {
  await sail(page, 'yacht');
  const button = page.locator('#partsButton'), names = page.locator('#partMap .part-label');
  await expect(names).toHaveCount(0);
  await button.focus(); await page.keyboard.press('Enter'); await page.clock.runFor(100);
  await expect(button).toHaveAttribute('aria-pressed', 'true'); await expect(names.first()).toBeFocused();
  const listed = await names.evaluateAll(all => all.map(b => b.dataset.part));
  for (const part of Object.keys(PARTS.yacht)) expect(listed).toContain(part);
  // No name lies over another, and all are on the screen above the dock.
  expect(await crowded(page)).toEqual([]);
  await page.locator('#partMap [data-part=engine]').focus(); await page.keyboard.press('Enter'); await page.clock.runFor(100);
  await expect(card(page)).toHaveAttribute('data-part', 'engine'); await expect(names).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement.closest('#gearFold') !== null)).toBe(true);
  await page.keyboard.press('Escape'); await expect(card(page)).toBeHidden();
  await button.click(); await expect(names.first()).toBeVisible(); await page.keyboard.press('Escape'); await expect(names).toHaveCount(0);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('the names find room on small screens too', async ({ page }) => {
    test.setTimeout(150000);
    await sail(page, 'yacht');
    for (const [width, height] of [[390, 844], [360, 640], [640, 360], [844, 390]]) {
      await page.setViewportSize({ width, height }); await page.clock.runFor(300);
      await page.locator('#partsButton').tap(); await page.clock.runFor(100);
      expect(await crowded(page), width + ' by ' + height).toEqual([]);
      await page.locator('#partsButton').tap(); await expect(page.locator('#partMap')).toHaveCount(0);
      // With the helm over, "Sejl ligeud" shows, and it must stay free.
      await page.keyboard.press('ArrowLeft'); await page.clock.runFor(300); await expect(page.locator('#helmCentre')).toBeVisible();
      await page.locator('#helmCentre').tap(); await page.clock.runFor(200);
    }
  });
  for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) test('cards leave the steering keys free, ' + size.width + ' wide', async ({ page }) => {
    test.setTimeout(150000);
    await page.setViewportSize(size); await sail(page, 'yacht');
    const button = page.locator('#partsButton'), tap = await button.boundingBox(); expect(tap.width).toBeGreaterThanOrEqual(44);
    await button.tap(); await page.clock.runFor(100);
    const listed = await page.locator('#partMap .part-label').evaluateAll(all => all.map(b => ({ part: b.dataset.part, height: b.offsetHeight, width: b.offsetWidth })));
    for (const part of Object.keys(PARTS.yacht)) expect(listed.map(l => l.part)).toContain(part);
    for (const label of listed) expect(Math.min(label.height, label.width), label.part).toBeGreaterThanOrEqual(44);
    for (const { part } of listed) {
      if (!await page.locator('#partMap').count()) await button.tap();
      await page.locator(`#partMap [data-part=${part}]`).tap(); await page.clock.runFor(100);
      const wrong = await card(page).evaluate(fold => {
        const box = fold.getBoundingClientRect(), hit = e => { const b = e.getBoundingClientRect(); return b.height && b.left < box.right && box.left < b.right && b.top < box.bottom && box.top < b.bottom; };
        return [...(box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight ? ['off the screen'] : []),
          ...['steerLeftKey', 'steerRightKey', 'touchHaul', 'touchEase'].filter(id => hit(document.getElementById(id))),
          ...[...fold.querySelectorAll('.card-act,.gear-close,.gear-card')].filter(b => b.offsetHeight < 44 || b.offsetWidth < 44).map(b => 'small: ' + b.textContent)];
      });
      expect(wrong, part).toEqual([]);
      await card(page).getByRole('button', { name: 'Luk' }).tap(); await expect(card(page)).toBeHidden();
    }
    expect(await press(page, 'main', true)).toBe(true);
    await expect(card(page)).toHaveAttribute('data-part', 'main');
  });
});

test('the yacht engine starts from its card and then has the same lever there as on the ferry', async ({ page }) => {
  await sail(page, 'yacht'); await reach(page, 'engine');
  await act(page, /^Start motoren, og tag sejlene ned/).click(); await page.clock.runFor(300);
  expect((await orders(page)).engine).toBe(0);
  for (const name of [...LEVER, 'Sæt sejl, og sluk motoren']) await expect(act(page, new RegExp('^' + name))).toBeVisible();
  await act(page, 'Frem').click(); await act(page, 'Frem').click(); await page.clock.runFor(100);
  expect((await orders(page)).engine).toBeCloseTo(.2, 5);
  // The starter turns the engine before the gear goes in.
  await page.clock.runFor(3000);
  await expect(card(page)).toContainText('Frem 20 %');
  await act(page, /^Brems/).click(); await expect(act(page, /^Brems/)).toHaveAttribute('aria-pressed', 'true');
  await act(page, /^Sæt sejl, og sluk motoren/).click(); await page.clock.runFor(100);
  expect((await orders(page)).engine).toBeUndefined();
});
