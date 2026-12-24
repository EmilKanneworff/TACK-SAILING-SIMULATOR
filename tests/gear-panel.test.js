'use strict';
// The boats' gear in the dock and on the boat: what is shown, what it orders,
// and that every layout keeps every function within reach.
const { introOption } = require('../scripts/browser-setup.cjs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader'] } });

const GEAR = {
  laser: ['release', 'vang', 'board', 'rudder', 'anchor', 'berth'],
  dinghy: ['furl', 'release', 'heaveTo', 'vang', 'traveller', 'anchor', 'berth', 'fenders'],
  yacht: ['furl', 'release', 'heaveTo', 'vang', 'traveller', 'preventer', 'engine', 'pilot', 'anchor', 'berth', 'fenders', 'mooring'],
  ac75: ['release', 'anchor', 'berth'],
  ac72: ['release', 'anchor', 'berth'],
  ferry: ['pilot', 'anchor', 'fenders']
};
const errors = [];
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', e => errors.push(e.message)); });
test.afterEach(() => expect(errors).toEqual([]));

async function sail(page, boat, dock = 0) {
  await page.clock.install();
  await page.goto(game + (dock ? '?dock=' + dock : ''));
  await page.waitForFunction(() => window.SAILING_GAME && window.TackGear);
  await page.locator('#quality').evaluate(s => { s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await (await introOption(page, '#introBoat')).selectOption(boat);
  await page.click('#startButton');
  await openWater(page);
}
// Steady wind and room on every side.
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
const read = page => page.evaluate(() => SailingGear.read(SAILING_GAME.state, SAILING_GAME.env));
const orders = page => page.evaluate(() => ({ ...TackGear.command }));
const tool = (page, id) => page.locator(`#sailingDock [data-tool=${id}]`).first();
const change = (page, boat) => page.evaluate(b => document.querySelector(`[data-boat="${b}"]`).click(), boat);
const shown = page => page.evaluate(() => [...new Set([...document.querySelectorAll('#sailingDock button[data-tool]')].map(b => b.dataset.tool))].sort());

test('each boat shows its own gear and nothing else', async ({ page }) => {
  test.setTimeout(120000);
  await sail(page, 'laser');
  for (const [boat, gear] of Object.entries(GEAR)) {
    await change(page, boat);
    await page.waitForFunction(b => SAILING_GAME.state.boatId === b, boat);
    await page.clock.runFor(300);
    expect(await shown(page), boat).toEqual([...gear].sort());
    for (const id of gear) await expect(tool(page, id), boat + ' ' + id).toHaveAccessibleName(/\S/);
  }
});

test('board and rudder move with their buttons and are drawn as they stand', async ({ page }) => {
  await sail(page, 'laser');
  await tool(page, 'board').click();
  expect(await orders(page)).toEqual({ board: .5 });
  await page.clock.runFor(400);
  const moving = (await read(page)).board;
  expect(moving).toBeGreaterThan(.5); expect(moving).toBeLessThan(1);
  await expect(tool(page, 'board')).toContainText('Løftes');
  await page.clock.runFor(4000);
  await expect(tool(page, 'board')).toContainText('Halvt');
  await tool(page, 'board').click(); await page.clock.runFor(4000);
  await expect(tool(page, 'board')).toContainText('Oppe');
  await tool(page, 'rudder').click(); await page.clock.runFor(4000);
  expect(await orders(page)).toEqual({ board: 0, rudderUp: true });
  await expect(tool(page, 'rudder')).toContainText('Oppe');
  await tool(page, 'rudder').click(); await tool(page, 'board').click(); await page.clock.runFor(5000);
  expect(await orders(page)).toEqual({});
  await expect(tool(page, 'board')).toContainText('Nede');
});

test('keys give the same orders as the buttons', async ({ page }) => {
  await sail(page, 'yacht');
  const press = async key => { await page.keyboard.press(key); await page.clock.runFor(80); return orders(page); };
  expect(await press('KeyL')).toEqual({ release: true });
  expect(await press('KeyL')).toEqual({});
  expect((await press('KeyF')).furl).toBeGreaterThan(0);
  await page.evaluate(() => TackGear.order('furl', null));
  expect((await press('KeyK')).vang).toBeDefined();
  expect((await press('KeyT')).traveller).toBeDefined();
  expect((await press('Digit6')).fenders).toBe(true);
  expect((await press('KeyP')).pilot).toMatchObject({ mode: 'course' });
  expect((await press('Period')).engine).toBeGreaterThan(0);
  // The Laser has no pilot, engine or fenders to answer the same keys.
  await change(page, 'laser'); await openWater(page);
  for (const key of ['KeyP', 'Period', 'Digit6', 'KeyF', 'KeyO']) expect(await press(key), key).toEqual({});
  expect((await press('KeyJ')).board).toBe(.5);
  expect((await press('KeyU')).rudderUp).toBe(true);
});

test('a grey button says why and gives no order', async ({ page }) => {
  await sail(page, 'yacht'); await openWater(page, { vx: 4 });
  const anchor = tool(page, 'anchor');
  await expect(anchor).toHaveAttribute('aria-disabled', 'true');
  await expect(anchor).toContainText(/For (høj fart|dybt)/);
  await anchor.click({ force: true }); await page.clock.runFor(100);
  expect((await orders(page)).anchor).toBeUndefined();
  await expect(page.locator('#toast')).toContainText(/\S/);
});

test('a hand on the helm takes over from the autopilot', async ({ page }) => {
  await sail(page, 'yacht');
  await tool(page, 'pilot').click(); await page.clock.runFor(1500);
  expect((await read(page)).pilot.mode).toBe('course');
  await page.keyboard.down('ArrowLeft'); await page.clock.runFor(500); await page.keyboard.up('ArrowLeft'); await page.clock.runFor(300);
  expect((await orders(page)).pilot).toBeUndefined();
  await expect(page.locator('#toast')).toContainText('Du styrer selv');
});

test('the board answers a click on the boat, and a drag still looks around', async ({ page }) => {
  await sail(page, 'laser');
  const at = await page.evaluate(() => {
    for (let y = 120; y < innerHeight - 170; y += 5) for (let x = 200; x < innerWidth - 320; x += 5)
      if (document.elementFromPoint(x, y)?.id === SAILING_GAME.scene.canvas.id && SailingGearView.pick(SAILING_GAME.scene, x, y, 6) === 'board') return { x, y };
    return null;
  });
  expect(at).not.toBeNull();
  await page.mouse.move(at.x, at.y); await page.clock.runFor(100);
  await expect(page.locator('.part-tip')).toBeVisible();
  await expect(page.locator('.part-tip')).toContainText('Sværd');
  await expect(page.locator('.part-tip')).toContainText('J');
  await page.mouse.down(); await page.mouse.move(at.x + 60, at.y, { steps: 4 }); await page.mouse.up();
  expect(await orders(page)).toEqual({});
  await page.clock.runFor(1500);
  const again = await page.evaluate(() => {
    for (let y = 120; y < innerHeight - 170; y += 5) for (let x = 200; x < innerWidth - 320; x += 5)
      if (SailingGearView.pick(SAILING_GAME.scene, x, y, 6) === 'board') return { x, y };
    return null;
  });
  await page.mouse.click(again.x, again.y);
  expect(await orders(page)).toEqual({ board: .5 });
});

test('changing boat, restarting and quick clicks in the middle of a movement', async ({ page }) => {
  test.setTimeout(120000);
  await sail(page, 'laser');
  for (const boat of ['laser', 'yacht', 'dinghy', 'ac75', 'ferry', 'ac72', 'laser']) {
    await change(page, boat); await page.waitForFunction(b => SAILING_GAME.state.boatId === b, boat); await page.clock.runFor(200);
    expect(await orders(page), boat).toEqual({});
    for (const id of GEAR[boat]) for (let i = 0; i < 3; i++) { await tool(page, id).evaluate(b => b.click()); await page.clock.runFor(30); }
    await page.evaluate(() => document.querySelector('#restartButton').click()); await page.clock.runFor(200);
    expect(await orders(page), boat).toEqual({});
    await expect(page.locator('#gearFold')).toBeHidden();
  }
  await expect(page.locator('#fatal')).toBeHidden();
});

// Everything a layout hides must be one or two presses away.
const reach = page => page.evaluate(async () => {
  const found = new Set(), look = () => document.querySelectorAll('#sailingDock button[data-tool],#gearFold button[data-tool]')
    .forEach(b => { if (b.checkVisibility()) found.add(b.dataset.tool); });
  const more = document.getElementById('dockMore'); if (more.checkVisibility() && !document.body.classList.contains('dock-open')) more.click();
  look();
  for (const s of ['[data-family]', '[data-tab]', '.gear-all']) for (let i = 0; i < document.querySelectorAll('#gearDock ' + s).length; i++) {
    document.querySelectorAll('#gearDock ' + s)[i].click(); look();
  }
  return [...found].sort();
});
const crowded = page => page.evaluate(() => {
  const dock = document.getElementById('sailingDock').getBoundingClientRect(), out = [];
  if (dock.left < 0 || dock.right > innerWidth || dock.top < 0 || dock.bottom > innerHeight + 1) out.push('dock');
  const list = [...document.querySelectorAll('#sailingDock button[data-tool],#sailingDock .gear-pick,#sailingDock .keycap,#sailingDock .dock-reef select,#menuButton')]
    .filter(e => e.checkVisibility()).map(e => [e.dataset.tool || e.id || e.className, e.getBoundingClientRect()]);
  list.forEach(([a, p], i) => list.slice(i + 1).forEach(([b, q]) => {
    if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) out.push(a + '/' + b);
  }));
  return out;
});
for (const [size, touch] of [[{ width: 1440, height: 900 }, false], [{ width: 1024, height: 768 }, false], [{ width: 390, height: 844 }, true], [{ width: 844, height: 390 }, true]])
  test.describe(`${size.width} by ${size.height}`, () => {
    test.use({ viewport: size, hasTouch: touch, isMobile: touch });
    test('all ten layouts keep every function and nothing overlaps', async ({ page }) => {
      test.setTimeout(240000);
      await sail(page, 'yacht', 1);
      for (let dock = 1; dock <= 10; dock++) {
        await expect(page.locator('html')).toHaveAttribute('data-gear', String(dock));
        for (const boat of ['yacht', 'laser', 'ferry']) {
          await change(page, boat); await page.waitForFunction(b => SAILING_GAME.state.boatId === b, boat);
          await page.evaluate(() => document.body.classList.remove('dock-open')); await page.clock.runFor(250);
          expect(await crowded(page), `${dock} ${boat}`).toEqual([]);
          expect(await reach(page), `${dock} ${boat}`).toEqual(expect.arrayContaining(GEAR[boat]));
          await page.keyboard.press('Escape');
        }
        await page.evaluate(() => document.querySelector('#dockReview button:last-child').click()); await page.clock.runFor(100);
      }
    });
  });

test('without ?dock there is no switcher, and the menu stands where it did', async ({ page }) => {
  await sail(page, 'yacht');
  await expect(page.locator('#dockReview')).toHaveCount(0);
  for (const id of ['#cameraButton', '#boatMenuButton', '#raceButton']) await expect(page.locator(id)).toBeVisible();
});

test('the fold-out opens from the keyboard and gives the helm back', async ({ page }) => {
  await sail(page, 'yacht', 5);
  const pick = page.locator('button[data-family=sail]');
  await pick.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('#gearFold')).toBeVisible(); await expect(pick).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('#gearFold')).toBeHidden(); await expect(pick).toHaveAttribute('aria-expanded', 'false');
  // As with the game's other panels, the helm has the keys again.
  await expect(page.locator('#sea')).toBeFocused();
});

test('the suggested tools follow the sailing, and favourites are remembered', async ({ page }) => {
  await sail(page, 'yacht', 9);
  const now = () => page.locator('#gearDock').getAttribute('data-now');
  expect(await now()).toBe('sailing');
  await openWater(page, { twa: 160 }); await page.clock.runFor(6000);
  expect(await now()).toBe('downwind');
  await page.locator('.gear-edit').click(); await page.locator('#gearRow [data-tool=fenders]').click(); await page.locator('.gear-edit').click();
  const kept = () => page.locator('.gear-kept [data-tool]').evaluateAll(list => list.map(b => b.dataset.tool));
  expect(await kept()).toContain('fenders');
  const before = await kept();
  await page.reload(); await page.waitForFunction(() => window.SAILING_GAME && document.querySelector('.gear-kept'));
  await (await introOption(page, '#introBoat')).selectOption('yacht'); await page.click('#startButton'); await page.clock.runFor(500);
  expect(await kept()).toEqual(before);
});
