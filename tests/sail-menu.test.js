'use strict';
// The sail menu on F: a dial for each sail in the dock, and the boat with the
// same sails in a ring above them. Both give the game's own orders.
const { chooseBoat } = require('../scripts/browser-setup.cjs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader'] } });

const SAILS = {
  laser: ['main', 'reef'], dinghy: ['main', 'jib', 'reef', 'gennaker', 'sheet'], yacht: ['main', 'jib', 'reef', 'gennaker', 'code0', 'spinnaker', 'sheet'],
  ac75: ['main', 'jib', 'reef', 'sheet'], ac72: ['main', 'jib', 'reef', 'sheet']
};
const errors = [];
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', e => errors.push(e.message)); });
test.afterEach(() => expect(errors).toEqual([]));

async function sail(page, boat, { twa = 60, speed = 5, touch } = {}) {
  await page.clock.install();
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME && window.TackGear);
  await page.locator('#quality').evaluate(s => { s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  if (touch) await page.evaluate(id => { document.querySelector('#boatPicker [data-boat="'+id+'"]').click(); }, boat);
  else await chooseBoat(page, boat);
  await page.click('#startButton');
  await page.evaluate(({ twa, speed }) => {
    const { state, env } = SAILING_GAME, P = SailPhysics, theta = (90 - twa) * P.DEG;
    Object.assign(env, { speed, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false });
    Object.assign(state, P.createState({ boatId: state.boatId, x: 0, y: -5000, time: state.time, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta), sheet: .5 }, env));
    SailingWeather.initialize(state, env);
  }, { twa, speed });
  await page.clock.runFor(700);
}
const look = page => page.evaluate(() => ({
  open: document.body.classList.contains('sail-menu-open'), ring: !!document.querySelector('.menu-ring:not([hidden])'),
  dials: [...document.querySelectorAll('#gearDials [data-dial^=sail-]')].map(e => e.dataset.dial.slice(5)),
  drawn: [...document.querySelectorAll('.menu-ring [data-part]')].map(e => e.dataset.part).sort(),
  up: [...document.querySelectorAll('.menu-ring [data-part][data-up]')].map(e => e.dataset.part).sort(),
  reef: +document.getElementById('reefSetting').value, crew: [1, 2, 3].find(i => document.getElementById('pose' + i).getAttribute('aria-pressed') === 'true'),
  note: document.querySelector('#gearDials .dial-note')?.textContent || ''
}));
const press = async (page, key, wait = 200) => { await page.keyboard.press(key); await page.clock.runFor(wait); return look(page); };

for (const [boat, dials] of Object.entries(SAILS)) test('F shows the sails of ' + boat + ' as dials and in the ring', async ({ page }) => {
  await sail(page, boat);
  expect((await look(page)).ring).toBe(false);
  expect(await press(page, 'KeyF')).toMatchObject({ open: true, ring: false, dials });
  // The picture comes with the first thing chosen.
  expect(await press(page, 'Digit4')).toMatchObject({ open: true, ring: true, drawn: dials.filter(id => id !== 'sheet' && id !== 'reef').sort() });
  // Esc and F both put it away, and the dock has its own dials again.
  expect(await press(page, 'Escape')).toMatchObject({ open: false, ring: false, dials: [] });
  // F again turns to the next three where there are more, and else shuts.
  await press(page, 'KeyF');expect((await press(page, 'KeyF')).open).toBe(boat !== 'laser');
  if ((await look(page)).open) await press(page, 'Escape');
  await page.locator('#gearDials [data-dial=details]').click();
  await expect(page.locator('#telemetryPanel')).toBeVisible();
});

test('4, 5 and 6 reef, set and take down, and 1, 2 and 3 stay the crew', async ({ page }) => {
  await sail(page, 'yacht');
  await press(page, 'KeyF');
  expect((await press(page, 'Digit6')).reef).toBe(1);
  expect((await press(page, 'Digit6')).reef).toBe(2);
  expect((await press(page, 'Digit6')).reef).toBe(0);
  expect((await press(page, 'Digit5', 9000)).up).toEqual(['main']);
  expect((await press(page, 'Digit5', 9000)).up).toEqual(['jib', 'main']);
  expect((await press(page, 'Digit4', 16000)).up).toEqual(['jib']);
  expect(await press(page, 'Digit3')).toMatchObject({ open: true, reef: 0, crew: 3 });
});

test('a sail in the ring takes the same order as its dial, and she still steers', async ({ page }) => {
  await sail(page, 'yacht');
  await press(page, 'KeyF');
  await page.locator('#gearDials [data-dial=sail-sheet]').click();
  const jib = page.locator('.menu-ring [data-part=jib]'), box = await jib.boundingBox();
  await page.mouse.click(box.x + box.width * .45, box.y + box.height * .7);await page.clock.runFor(9000);
  expect((await look(page)).up).toEqual(['main']);
  await page.locator('#gearDials [data-dial=sail-jib]').click();await page.clock.runFor(9000);
  expect((await look(page)).up).toEqual(['jib', 'main']);
  // A dial lights its own sail in the picture.
  await page.locator('#gearDials [data-dial=sail-jib]').hover();
  await expect(jib).toHaveAttribute('data-lit', '');
  await page.keyboard.down('ArrowRight');await page.clock.runFor(700);
  expect(await page.evaluate(() => Math.abs(SAILING_GAME.state.rudder))).toBeGreaterThan(.05);
  await page.keyboard.up('ArrowRight');
  expect((await look(page)).open).toBe(true);
});

test('Mere opens the card where the jib is rolled part way, on the boats that can', async ({ page }) => {
  await sail(page, 'dinghy');
  await press(page, 'KeyF');
  await page.locator('#gearDials [data-dial=more]').click();
  expect((await look(page)).open).toBe(false);
  await page.locator('#gear-furl').fill('50');
  expect(await page.evaluate(() => TackGear.command.furl)).toBeCloseTo(.5);
  await page.keyboard.press('Escape');await expect(page.locator('#gearFold')).toBeHidden();
});

test('a sail that cannot fill here waits, and says how far to bear away', async ({ page }) => {
  await sail(page, 'yacht', { twa: 50 });
  await page.evaluate(() => { SAILING_GAME.env.difficulty = 'easy'; });
  await press(page, 'KeyF');
  await press(page, 'KeyF');
  const s = await press(page, 'Digit6');
  expect(s.note).toMatch(/^Spiler venter\. Fald af til \d+°, så sætter besætningen sejlet\.$/);expect(s.up).not.toContain('spinnaker');
  await expect(page.locator('#gearDials [data-dial=sail-spinnaker]')).toHaveAttribute('data-hint', '');
});

for (const boat of ['ferry', 'windsurfer']) test('F keeps its own work on the ' + boat, async ({ page }) => {
  await sail(page, boat);
  expect((await press(page, 'KeyF')).open).toBe(false);
});

for (const [name, viewport, touch] of [['a wide screen', { width: 1440, height: 900 }], ['a small screen', { width: 1100, height: 800 }], ['a phone', { width: 390, height: 760 }, true], ['a phone on its side', { width: 844, height: 390 }, true]])
  test('the ring lies clear of the dock, the chart and the menu on ' + name, async ({ browser }) => {
    const context = await browser.newContext({ viewport, hasTouch: !!touch, isMobile: !!touch }), page = await context.newPage();
    try {
      await sail(page, 'yacht', { touch });
      if (touch) await page.locator('#sailPlanToggle').click();else await page.keyboard.press('KeyF');
      await page.locator('#gearDials [data-dial=sail-sheet]').click();
      await page.clock.runFor(500);
      const hit = await page.evaluate(() => {
        const box = e => e.getBoundingClientRect(), ring = box(document.querySelector('.menu-ring')), cx = ring.x + ring.width / 2, cy = ring.y + ring.height / 2, r = ring.width / 2;
        const near = b => Math.hypot(Math.max(b.left - cx, 0, cx - b.right), Math.max(b.top - cy, 0, cy - b.bottom)) < r;
        return { size: ring.width, inside: ring.left >= 0 && ring.top >= 0 && ring.right <= innerWidth, over: [...document.querySelectorAll('#sailingDock,#courseCard,.tools button')].filter(e => e.getClientRects().length && near(box(e))).map(e => e.id || e.className) };
      });
      expect(hit.size).toBeGreaterThan(100);expect(hit.inside).toBe(true);expect(hit.over).toEqual([]);
    } finally { await context.close(); }
  });

// The owner's rule: going into the sails leaves the view as it is. The picture
// of the boat comes when something there is chosen, and goes when the menu does.
const SAILING = Object.values(require('../assets/simulation/node.js').createSimulation().profiles.ALL).filter(c => c.kind !== 'motor').map(c => c.id);
for (const boat of SAILING) test('F leaves the chart and waits with the picture until a tile is chosen on ' + boat, async ({ page }) => {
  await sail(page, boat);
  const map = page.locator('#map');
  for (const choose of [() => press(page, 'Digit4'), async () => { await page.locator('#gearDials [data-dial^=sail-]').first().click(); await page.clock.runFor(200); return look(page); }]) {
    expect(await press(page, 'KeyF')).toMatchObject({ open: true, ring: false });
    await expect(map).toBeVisible();
    expect(await choose()).toMatchObject({ open: true, ring: true });
    expect(await press(page, 'Escape')).toMatchObject({ open: false, ring: false });
    await expect(map).toBeVisible();
  }
  // The dial that says Sejl is the same way in.
  await page.locator('#gearDials [data-dial=reef]').click();
  await page.clock.runFor(200);
  expect(await look(page)).toMatchObject({ open: true, ring: false });
});
