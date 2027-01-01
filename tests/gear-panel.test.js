'use strict';
// The boats' gear in the dock and on the boat: what is shown, what it orders,
// and that every function is within reach on every screen.
const { chooseReef, chooseBoat } = require('../scripts/browser-setup.cjs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader'] } });

const GEAR = {
  laser: ['release', 'vang', 'board', 'rudder', 'anchor', 'berth'],
  dinghy: ['furl', 'release', 'heaveTo', 'vang', 'traveller', 'engine', 'anchor', 'berth', 'fenders'],
  yacht: ['furl', 'release', 'heaveTo', 'vang', 'traveller', 'preventer', 'engine', 'pilot', 'anchor', 'berth', 'fenders', 'mooring'],
  ac75: ['release', 'anchor', 'berth'],
  ac72: ['release', 'anchor', 'berth'],
  ferry: ['pilot', 'anchor', 'fenders'],
  rib: ['anchor', 'land', 'tube'], jetski: ['anchor', 'land', 'tube'], mahogni: ['anchor', 'fenders', 'tube'], windsurfer: [],
  skiff: ['release', 'vang', 'board', 'anchor', 'berth'],
  folkboat: ['release', 'vang', 'traveller', 'heaveTo', 'anchor', 'mooring', 'berth', 'fenders'],
  optimist: ['release', 'vang', 'board', 'anchor', 'berth'],
  '29er': ['release', 'vang', 'board', 'anchor', 'berth'],
  '12metre': ['release', 'vang', 'traveller', 'heaveTo', 'engine', 'anchor', 'berth', 'fenders']
};
// The dials that open a group: a menu in the dials themselves, or a fold-out.
// Vandsport (the dial 'play') opens the towed toys, the tube (owner's choice B, 29 Dec).
const GROUPS = ['trim', 'foils', 'harbour', 'play'];
// Under power each tool of the harbour has a dial of its own.
const HARBOUR = ['pilot', 'anchor', 'berth', 'fenders', 'mooring', 'land'], OWN = HARBOUR.map(id => `#gearDials [data-dial=${id}]`).join();
const errors = [];
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', e => errors.push(e.message)); });
test.afterEach(() => expect(errors).toEqual([]));

async function sail(page, boat) {
  await page.clock.install();
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME && window.TackGear);
  await page.locator('#quality').evaluate(s => { s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await chooseBoat(page, boat);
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
// While a menu is open its points stand where the other dials stood.
const shut = async page => { if (await page.locator('body.dial-menu-open').count()) await page.locator('#gearDials [data-dial=shut]').click(); };
// The jib is rolled from the sail menu, behind Mere.
async function openFurl(page) {
  if (await page.locator('#gear-furl').count() && await page.locator('#gear-furl').isVisible()) return true;
  await shut(page);
  const sails = page.locator('#gearDials [data-dial=reef]'), more = page.locator('#gearDials [data-dial=more]');
  if (!await sails.count() || !await sails.isVisible()) return false;
  await sails.click();
  const there = await more.count() > 0; if (there) await more.click();
  const seen = there && await page.locator('#gear-furl').isVisible();
  if (!seen) await page.keyboard.press('Escape');
  return seen;
}
const withFurl = async (page, found) => { if (await openFurl(page)) { found.push('furl'); await page.keyboard.press('Escape'); await page.clock.runFor(50); } return found.sort(); };
// The gear lies in groups: open the one that holds the tool.
async function tool(page, id) {
  if (id === 'furl') { await openFurl(page); return page.locator('#gear-furl'); }
  // The engine is one press on its own dial, with no group to open. Under
  // engine the same key and press set the sails again.
  if (id === 'engine') { await shut(page); return page.locator('#gearDials :is([data-dial=engine],[data-dial=sails])'); }
  const own = page.locator(`#gearDials [data-dial=${id}]`);
  if (HARBOUR.includes(id) && await own.count()) return own;
  const button = page.locator(`:is(#gearFold [data-tool=${id}],#gearDials [data-point=${id}])`);
  for (const group of GROUPS) {
    if (await button.count()) break;
    await shut(page);
    const dial = page.locator(`#gearDials [data-dial=${group}]`);
    if (await dial.count() && await dial.isVisible()) await dial.click(); // Under engine the sails' groups are away.
  }
  return button;
}
const change = (page, boat) => page.evaluate(b => document.querySelector(`[data-boat="${b}"]`).click(), boat);
const shown = page => page.evaluate(([groups, own]) => {
  const found = document.querySelector('#gearDials [data-dial=engine]') ? ['engine'] : [];
  found.push(...[...document.querySelectorAll(own)].map(b => b.dataset.dial));
  for (const id of groups) {
    const dial = document.querySelector(`#gearDials [data-dial=${id}]`); if (!dial) continue;
    dial.click(); found.push(...[...document.querySelectorAll('#gearFold button[data-tool],#gearDials [data-point]')].map(b => b.dataset.tool || b.dataset.point));
    (document.querySelector('#gearDials [data-dial=shut]') || dial).click();
  }
  return [...new Set(found)].sort(); // The board is in the trim menu and has its own dial.
}, [GROUPS, OWN]);

// M opens the engine's group, and 4 starts or stops her.
const engine = async page => { for (const key of ['KeyM', 'Digit4', 'Escape']) await page.keyboard.press(key); };
test('each boat shows its own gear and nothing else', async ({ page }) => {
  test.setTimeout(120000);
  await sail(page, 'laser');
  for (const [boat, gear] of Object.entries(GEAR)) {
    await change(page, boat);
    await page.waitForFunction(b => SAILING_GAME.state.boatId === b, boat);
    await page.clock.runFor(300);
    expect(await withFurl(page, await shown(page)), boat).toEqual([...gear].sort());
    for (const id of gear) await expect(await tool(page, id), boat + ' ' + id).toHaveAccessibleName(/\S/);
  }
});

test('board and rudder move with their buttons and are drawn as they stand', async ({ page }) => {
  await sail(page, 'laser');
  await (await tool(page, 'board')).click();
  expect(await orders(page)).toEqual({ board: .5 });
  await page.clock.runFor(400);
  const moving = (await read(page)).board;
  expect(moving).toBeGreaterThan(.5); expect(moving).toBeLessThan(1);
  await expect(await tool(page, 'board')).toHaveAccessibleName(/Løftes/i);
  await page.clock.runFor(4000);
  await expect(await tool(page, 'board')).toHaveAccessibleName(/Halvt/i);
  await (await tool(page, 'board')).click(); await page.clock.runFor(4000);
  await expect(await tool(page, 'board')).toHaveAccessibleName(/Oppe/i);
  await (await tool(page, 'rudder')).click(); await page.clock.runFor(4000);
  expect(await orders(page)).toEqual({ board: 0, rudderUp: true });
  await expect(await tool(page, 'rudder')).toHaveAccessibleName(/Oppe/i);
  await (await tool(page, 'rudder')).click(); await (await tool(page, 'board')).click(); await page.clock.runFor(5000);
  expect(await orders(page)).toEqual({});
  await expect(await tool(page, 'board')).toHaveAccessibleName(/Nede/i);
});

test('keys give the same orders as the buttons', async ({ page }) => {
  await sail(page, 'yacht');
  const press = async key => { await page.keyboard.press(key); await page.clock.runFor(80); return orders(page); };
  expect(await press('KeyL')).toEqual({ release: true });
  expect(await press('KeyL')).toEqual({});
  // F opens the sails, and the jib is rolled part way behind Mere.
  expect(await press('KeyF')).toEqual({}); await page.locator('#gearDials [data-dial=more]').click();
  await expect(page.locator('#gearFold')).toHaveAttribute('aria-label', 'Reb'); await expect(page.locator('body')).not.toHaveClass(/sail-menu-open/);
  await page.locator('#gear-furl').fill('50'); expect((await orders(page)).furl).toBeCloseTo(.5);
  await page.evaluate(() => TackGear.order('furl', null)); await page.keyboard.press('Escape');
  for (const [key, open] of [['KeyG', '.menu-ring'], ['KeyH', '.key-line']]) {
    expect(await press(key)).toEqual({}); await expect(page.locator(open)).toBeVisible();
    await press('Escape'); expect(await page.evaluate(() => TackDialMenu.state() || TackKeyGroups.now.current())).toBeNull();
  }
  expect((await press('KeyK')).vang).toBeDefined();
  expect((await press('KeyT')).traveller).toBeDefined();
  // Fenders are the harbour's fourth key, on the same page.
  await press('KeyH'); expect((await press('Digit7')).fenders).toBe(true); await press('Escape');
  expect((await press('KeyP')).pilot).toMatchObject({ mode: 'course' });
  expect((await press('Period')).engine).toBeGreaterThan(0);
  // The Laser has no pilot, engine or fenders to answer the same keys.
  await change(page, 'laser'); await openWater(page);
  for (const key of ['KeyP', 'Period', 'Digit6', 'KeyF', 'Escape', 'KeyO']) expect(await press(key), key).toEqual({});
  await press('KeyJ'); expect((await press('Digit4')).board).toBe(.5); await press('Escape');
  expect((await press('KeyU')).rudderUp).toBe(true);
});

// Fenders, lines and anchor are wanted at once when one comes in under engine.
// The 12 Metre has an engine but no bow thruster: no Bov dials, and Q and E stay the crew's.
test('under engine the 12 Metre shows no bow thruster, as her engine has none', async ({ page }) => {
  await sail(page, '12metre'); await openWater(page, { vx: 0 });
  await engine(page); await page.clock.runFor(4000);
  await expect(page.locator('#gearDials [data-dial=anchor]')).toBeVisible();
  await expect(page.locator('#gearDials [data-dial=bowPort], #gearDials [data-dial=bowStarboard]')).toHaveCount(0);
  expect(await page.evaluate(() => SAILING_GAME.state.gear.engine.order)).toBeGreaterThanOrEqual(0);
});

for (const boat of ['yacht', 'dinghy']) test('under engine the ' + boat + ' has the harbour at hand, and Q and E drive her bow thruster', async ({ page }) => {
  await sail(page, boat); await openWater(page, { vx: 0, speed: 0 }); // Calm: a boat with way on answers her thruster less.
  const dial = id => page.locator(`#gearDials [data-dial=${id}]`), heading = () => page.evaluate(() => SAILING_GAME.state.theta);
  // Under sail the harbour is one dial, and E sends the crew to starboard.
  await expect(dial('harbour')).toBeVisible(); await expect(dial('fenders')).toHaveCount(0);
  await page.keyboard.down('KeyE'); await page.clock.runFor(200); await page.keyboard.up('KeyE');
  expect((await orders(page)).bow).toBeUndefined();
  await engine(page); await page.clock.runFor(4000);
  await expect(dial('harbour')).toHaveCount(0);
  await expect(dial('anchor')).toBeVisible(); await expect(dial('anchor').locator('kbd')).toHaveText('R');
  for (const [id, key] of Object.entries({ bowPort: 'Q', bowStarboard: 'E' })) {
    await expect(dial(id)).toBeVisible(); await expect(dial(id)).toHaveAttribute('aria-keyshortcuts', key);
  }
  await expect(dial('fenders')).toBeVisible(); await expect(dial('berth')).toBeVisible();
  // Fenders by the dial, and back through H.
  await dial('fenders').click(); await page.clock.runFor(200);
  expect((await orders(page)).fenders).toBe(true); await expect(dial('fenders')).toHaveAttribute('aria-pressed', 'true');
  // Which of H's pages the fenders stand on is the boat's own matter.
  await page.keyboard.press('KeyH');
  let slot;
  for (let i = 0; i < 3 && !(slot = await page.evaluate(() => TackKeyGroups.now.current().keys.find(k => k[1] === 'Fendere')?.[0])); i++) await page.keyboard.press('KeyH');
  await page.keyboard.press('Digit' + slot); await page.keyboard.press('Escape');
  await page.clock.runFor(200); expect((await orders(page)).fenders).toBeUndefined();
  // Q pushes water to port, as on the ferry, so her bow goes to starboard for as long as it is held.
  const from = await heading();
  await page.keyboard.down('KeyQ'); await page.clock.runFor(3000);
  expect((await orders(page)).bow).toBe(1); await expect(dial('bowPort')).toHaveClass(/input-active/);
  await expect(page.locator('.hv-bow')).toHaveAttribute('d', /^M20/);
  await page.keyboard.up('KeyQ'); await page.clock.runFor(200);
  expect((await orders(page)).bow).toBeUndefined(); expect(await heading()).toBeLessThan(from - .1);
  // The dial works for as long as a finger is on it.
  const box = await dial('bowStarboard').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 12); await page.mouse.down(); await page.clock.runFor(300);
  expect((await orders(page)).bow).toBe(-1); await page.mouse.up(); await page.clock.runFor(200);
  expect((await orders(page)).bow).toBeUndefined();
  // With the sails up again the crew has the keys.
  await page.keyboard.down('KeyQ'); await engine(page); await page.clock.runFor(200);
  expect(await orders(page)).toEqual({}); await page.keyboard.up('KeyQ');
});

for (const boat of ['yacht', 'dinghy']) test('M starts the ' + boat + ' engine with the sails down, and M again sets them as they were', async ({ page }) => {
  await sail(page, boat); await openWater(page, { vx: 2 });
  const field = page.locator('#gearDials [data-dial=engine]'), lever = page.locator('#engineLever');
  const now = () => page.evaluate(() => { const s = SAILING_GAME.state; return { engine: TackGear.command.engine, main: s.sailSet?.main ?? 1, jib: s.sailSet?.jib ?? 1, reef: Math.round(s.cruiserRig?.reefTarget ?? +document.getElementById('reefSetting').value) }; });
  await chooseReef(page, 1); await page.clock.runFor(2500);
  await expect(field).toHaveAccessibleName('Motor: Slukket'); await expect(lever).toBeHidden();
  await engine(page); await page.clock.runFor(1000);
  await expect(lever).toBeVisible(); await expect(page.locator('#sheetControl')).toBeHidden(); await expect(field).toBeHidden();
  // The jib goes first, then the main, and the engine idles in neutral.
  let s = await now(); expect(s.engine).toBe(0); expect(s.main).toBeGreaterThan(s.jib);
  await page.clock.runFor(6500); s = await now(); expect([s.main, s.jib]).toEqual([0, 0]);
  expect((await read(page)).engine.rpm).toBe(850);
  await page.keyboard.down('ArrowUp'); await page.clock.runFor(700); await page.keyboard.up('ArrowUp'); await page.clock.runFor(100);
  expect((await now()).engine).toBeGreaterThan(.4); await expect(page.locator('#engineOrder')).toContainText('Frem');
  await page.keyboard.press('Space'); await page.clock.runFor(100); expect((await now()).engine).toBe(0);
  await engine(page); await page.clock.runFor(8000);
  s = await now(); expect(s).toEqual({ engine: undefined, main: 1, jib: 1, reef: 1 });
  await expect(lever).toBeHidden(); await expect(page.locator('#sheetControl')).toBeVisible();
});

test('a boat without an engine says so', async ({ page }) => {
  await sail(page, 'laser'); await page.keyboard.press('KeyM'); await page.clock.runFor(100);
  await expect(page.locator('#toast')).toContainText('ingen motor'); expect(await orders(page)).toEqual({});
});

test('the engine lever on the yacht is the lever on the ferry', async ({ page }) => {
  await sail(page, 'yacht'); await engine(page); await page.clock.runFor(500);
  const shape = id => page.locator(id + ' .bridge-lever').evaluate(e => [...e.querySelectorAll('*')].map(n => n.tagName + '.' + n.className).join(' '));
  const box = async id => { const b = await page.locator(id).boundingBox(); return [b.x, b.width].map(Math.round); };
  const own = await shape('#engineLever'), place = await box('#engineLever');
  await change(page, 'ferry'); await page.clock.runFor(500);
  expect(await shape('#bridgeLever')).toBe(own); expect(await box('#bridgeLever')).toEqual(place);
});

test('a grey button says why and gives no order', async ({ page }) => {
  await sail(page, 'yacht'); await openWater(page, { vx: 4 });
  // The anchor has its own dial now: grey, with the reason in its name.
  const anchor = page.locator('#gearDials [data-dial=anchor]');
  await expect(anchor).toHaveAttribute('data-off', '');
  await expect(anchor).toHaveAttribute('aria-label', /For (høj fart|dybt)/);
  await anchor.click({ force: true }); await page.clock.runFor(100);
  expect((await orders(page)).anchor).toBeUndefined();
  await expect(page.locator('#toast')).toContainText(/\S/);
});

test('the anchor shows and says each step, in its panel and with the panel closed', async ({ page }) => {
  test.setTimeout(150000);
  await sail(page, 'dinghy');
  await page.evaluate(() => {
    const { state, env } = SAILING_GAME, P = SailPhysics;
    env.speed = 9; Object.assign(state, P.createState({ boatId: 'dinghy', x: 133, y: -140, time: state.time, theta: 2.1, vx: 0, vy: 0, sheet: 0 }, env));
    // Sails down, so that she only drifts.
    for (const type of ['main', 'jib']) SAILING_GAME.toggleSail?.(type);
  });
  const now = page.locator('.anchor-now'), picture = page.locator('.anchor-picture'), toast = page.locator('#toast'), rode = page.locator('.anchor-picture .rode');
  await (await tool(page, 'anchor')).click(); await page.clock.runFor(400);
  await expect(now).toHaveText('Ankeret falder mod bunden');
  await expect(toast).toHaveText('Ankeret falder.');
  await expect(picture).toHaveAttribute('data-tone', 'work');
  await page.clock.runFor(8000);
  await expect(now).toHaveText('Ankeret er på bunden. Linen løber ud');
  const first = await rode.getAttribute('d');
  await page.clock.runFor(8000);
  expect(await rode.getAttribute('d')).not.toBe(first);
  // With the panel closed the dial in the dock says it, with the metres of line.
  await page.keyboard.press('Escape');
  await expect(page.locator('#gearDials [data-dial=harbour]')).toHaveAccessibleName(/Anker: line ud/i);
  await expect(page.locator('#gearDials [data-dial=harbour] .dial-unit')).toHaveText('m');
  // R is the next press: stop, and the line is held as long as it is then.
  const next = () => page.keyboard.press('KeyR');
  await next(); await page.clock.runFor(100);
  const held = (await read(page)).anchor.rode;
  await page.clock.runFor(5000);
  expect(Math.abs((await read(page)).anchor.rode - held)).toBeLessThan(.6);
  await next(); await page.clock.runFor(700);
  await expect(toast).toHaveText('Båden hales op til ankeret.');
  // Regret it with the card: stop hauling, give line again, and then bring it home.
  await (await tool(page, 'anchor')).click(); await page.clock.runFor(300);
  const go = page.locator('.anchor-controls .anchor-go');
  await expect(go).toHaveText('Stop'); await go.click(); await page.clock.runFor(300);
  await expect(go).toHaveText('Hal ind'); await go.click();
  await page.clock.runFor(40000);
  expect((await read(page)).anchor.phase).toBe('stowed');
  await expect(now).toHaveText('Ankeret er oppe');
  await expect(go).toHaveText('Slip anker');
});

test('a knock is told once and leaves scratches in the side; fenders are squeezed and save the paint', async ({ page }) => {
  test.setTimeout(150000);
  await sail(page, 'dinghy');
  const toast = page.locator('#toast');
  // Drifts broadside into the quay in Faaborg at two knots, the sheet in so the
  // boom stays over her: this is about the hull, not the boom.
  const quay = { x: 111.08, y: -65.09, theta: -1.5273, n: { x: .9991, y: .0434 } };
  // The tyres on that quay save the paint as well. The piles of this jetty do not.
  const jetty = { x: 210.48, y: -99.74, theta: -1.7462, n: { x: .9847, y: -.1745 } };
  const knock = async (fenders, spot) => {
    await page.evaluate(({ out, spot: { n, ...at } }) => {
      const { state, env } = SAILING_GAME, P = SailPhysics;
      env.speed = 0; Object.assign(state, P.createState({ boatId: 'dinghy', ...at, time: state.time, vx: 0, vy: 0, sheet: 1 }, env), { touch: undefined });
      state.gear = out ? { fenders: 1 } : undefined; TackGear.order('fenders', out || null);
      const gap = SailingGear.nearestDock(state, SailingBoats.get('dinghy')).distance - .45;
      state.x += n.x * gap; state.y += n.y * gap; state.vx = n.x; state.vy = n.y;
    }, { out: fenders, spot });
    let squeezed = 0;
    for (let i = 0; i < 24; i++) { await page.clock.runFor(100); squeezed = Math.max(squeezed, ...(await read(page)).fenders.press, 0); }
    return page.evaluate(({ squeezed }) => {
      const mesh = SAILING_GAME.scene.hull.getObjectByName('scratches'), { camera, sailor } = SAILING_GAME.scene;
      return { squeezed, marks: SAILING_GAME.state.touch.marks.length, drawn: !!mesh?.visible && mesh.geometry.attributes.position.count, sway: sailor.position.length(), camera: camera.position.toArray().every(Number.isFinite) };
    }, { squeezed });
  };
  const soft = await knock(true, quay);
  await expect(toast).toHaveText(/^Fenderne tog stødet mod kajen · \d,\d knob$/);
  expect(soft).toMatchObject({ marks: 0, drawn: false, camera: true });
  expect(soft.squeezed).toBeGreaterThan(.3);
  const tyres = await knock(false, quay);
  await expect(toast).toHaveText(/^Dækkene tog stødet mod kajen · \d,\d knob$/);
  expect(tyres.marks).toBe(0);
  const hard = await knock(false, jetty);
  await expect(toast).toHaveText(/^Stødte mod (broen|pælen) med \d,\d knob · skrammer i siden$/);
  expect(hard.marks).toBeGreaterThan(0); expect(hard.drawn).toBeGreaterThan(20); expect(hard.sway).toBeLessThan(.1);
  // They go with her out to sea, and a new start gives a clean boat.
  await page.evaluate(() => { const { state } = SAILING_GAME; state.x = 0; state.y = -5000; });
  await page.clock.runFor(1500);
  const visible = () => page.evaluate(() => SAILING_GAME.scene.hull.getObjectByName('scratches').visible);
  expect(await visible()).toBe(true);
  await openWater(page);
  await page.evaluate(() => { delete SAILING_GAME.state.touch; }); await page.clock.runFor(300);
  expect(await visible()).toBe(false);
});

test('a boat with a name tag over her can be scratched too', async ({ page }) => {
  await sail(page, 'dinghy');
  const drawn = await page.evaluate(() => {
    const { scene, state } = SAILING_GAME, tag = new THREE.Sprite(new THREE.SpriteMaterial());
    tag.position.y = 9; scene.hull.add(tag);
    const scratches = new TackKnocks.Scratches(scene);
    scratches.update({ time: state.time, touch: { marks: [{ x: 1, z: 0, side: 1, length: .8, deep: .7 }] } });
    return scratches.mesh.geometry.attributes.position?.count || 0;
  });
  expect(drawn).toBeGreaterThan(20);
});

test('a hand on the helm takes over from the autopilot', async ({ page }) => {
  await sail(page, 'yacht');
  await (await tool(page, 'pilot')).click(); await page.clock.runFor(1500);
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
  // A press opens the board's card, and the order is given there.
  await page.mouse.click(again.x, again.y);
  expect(await orders(page)).toEqual({});
  await expect(page.locator('#gearFold')).toHaveAttribute('aria-label', 'Sværd');
  await page.locator('#gearFold').getByRole('button', { name: 'Halvt', exact: true }).click();
  expect(await orders(page)).toEqual({ board: .5 });
});

test('changing boat, restarting and quick clicks in the middle of a movement', async ({ page }) => {
  test.setTimeout(120000);
  await sail(page, 'laser');
  for (const boat of ['laser', 'yacht', 'dinghy', 'ac75', 'ferry', 'rib', 'jetski', 'mahogni', 'windsurfer', 'skiff', 'ac72', 'laser']) {
    await change(page, boat); await page.waitForFunction(b => SAILING_GAME.state.boatId === b, boat); await page.clock.runFor(200);
    expect(await orders(page), boat).toEqual({});
    for (const id of GEAR[boat]) for (let i = 0; i < 3; i++) {
      const button = await tool(page, id);
      // On the trailer her gear is away, this button with it, and Vandsport too.
      if ((id === 'land' && i || id === 'tube') && !await button.count()) break;
      await button.evaluate(b => b.click()); await page.clock.runFor(30);
    }
    await page.evaluate(() => document.querySelector('#restartButton').click()); await page.clock.runFor(200);
    expect(await orders(page), boat).toEqual({});
    await expect(page.locator('#gearFold')).toBeHidden(); await expect(page.locator('.menu-ring')).toBeHidden();
  }
  await expect(page.locator('#fatal')).toBeHidden();
});

// Every function must be two presses away, three on a phone.
const reach = page => page.evaluate(([groups, own]) => {
  const found = [], more = document.getElementById('dockMore');
  if (more.checkVisibility() && !document.body.classList.contains('dock-open')) more.click();
  if (document.querySelector('#gearDials [data-dial=engine]')?.checkVisibility()) found.push('engine');
  found.push(...[...document.querySelectorAll(own)].filter(b => b.checkVisibility()).map(b => b.dataset.dial));
  for (const id of groups) {
    const group = document.querySelector(`#gearDials [data-dial=${id}]`); if (!group?.checkVisibility()) continue;
    group.click();
    found.push(...[...document.querySelectorAll('#gearDials [data-point]')].filter(b => { const at = b.getBoundingClientRect(); return b.checkVisibility() && at.left >= 0 && at.right <= innerWidth && at.top >= 0 && at.bottom <= innerHeight; }).map(b => b.dataset.point));
    const fold = document.getElementById('gearFold').getBoundingClientRect();
    if (fold.left >= 0 && fold.right <= innerWidth && fold.top >= 0) found.push(...[...document.querySelectorAll('#gearFold button[data-tool]')].filter(b => b.checkVisibility()).map(b => b.dataset.tool));
    (document.querySelector('#gearDials [data-dial=shut]') || group).click();
  }
  return [...new Set(found)].sort();
}, [GROUPS, OWN]);
const crowded = page => page.evaluate(() => {
  const dock = document.getElementById('sailingDock').getBoundingClientRect(), out = [];
  if (dock.left < 0 || dock.right > innerWidth || dock.top < 0 || dock.bottom > innerHeight + 1) out.push('dock');
  const list = [...document.querySelectorAll('#sailingDock .gear-dial,#sailingDock .keycap')]
    .filter(e => e.checkVisibility()).map(e => [e.dataset.dial || e.id || e.className, e.getBoundingClientRect()]);
  for (const [name, box] of list) if (box.left < dock.left - 1 || box.right > dock.right + 1) out.push(name + ' outside');
  list.forEach(([a, p], i) => list.slice(i + 1).forEach(([b, q]) => {
    if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) out.push(a + '/' + b);
  }));
  return out;
});
for (const [size, touch] of [[{ width: 1440, height: 900 }, false], [{ width: 1024, height: 768 }, false], [{ width: 390, height: 844 }, true], [{ width: 844, height: 390 }, true]])
  test.describe(`${size.width} by ${size.height}`, () => {
    test.use({ viewport: size, hasTouch: touch, isMobile: touch });
    test('every function is within reach and nothing overlaps', async ({ page }) => {
      test.setTimeout(120000);
      await sail(page, 'yacht');
      for (const boat of Object.keys(GEAR)) {
        await change(page, boat); await page.waitForFunction(b => SAILING_GAME.state.boatId === b, boat);
        await page.evaluate(() => document.body.classList.remove('dock-open')); await page.clock.runFor(250);
        expect(await crowded(page), boat).toEqual([]);
        expect(await withFurl(page, await reach(page)), boat).toEqual([...GEAR[boat]].sort());
        expect(await crowded(page), boat + ' open').toEqual([]);
      }
    });
  });

test('the menu stands where it did, with a name on every picture', async ({ page }) => {
  await sail(page, 'yacht');
  for (const id of ['#cameraButton', '#boatMenuButton', '#raceButton']) {
    await expect(page.locator(id)).toBeVisible(); await expect(page.locator(id)).toHaveAccessibleName(/\S/);
  }
});

test('the fold-out opens from the keyboard and gives the helm back', async ({ page }) => {
  await sail(page, 'yacht');
  const pick = page.locator('#gearDials [data-dial=harbour]');
  await pick.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('#gearFold')).toBeVisible(); await expect(pick).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('#gearFold')).toBeHidden(); await expect(pick).toHaveAttribute('aria-expanded', 'false');
  // As with the game's other panels, the helm has the keys again.
  await expect(page.locator('#sea')).toBeFocused();
});

test('the dock goes narrow, then away, then comes back, and she still answers her keys', async ({ page }) => {
  await sail(page, 'yacht');
  const dock = page.locator('#sailingDock'), tab = page.locator('#dockToggle'), slim = page.locator('#slimDock');
  await expect(slim).toBeHidden();
  await page.locator('#gearDials [data-dial=trim]').click();
  await tab.click();
  await expect(dock).toBeHidden(); await expect(page.locator('#gearFold')).toBeHidden(); await expect(slim).toBeVisible();
  await expect(tab).toHaveAttribute('aria-expanded', 'false'); await expect(page.locator('#sea')).toBeFocused();
  // The narrow dock says the same as the whole one, low in the middle.
  await page.clock.runFor(300);
  expect(await slim.textContent()).toContain(await page.locator('#speed').textContent());
  await expect(slim.locator('.slim-reading:visible small')).toHaveText(['Fart', 'Vind', 'Relativ vind', 'Kurs', /^(Krængning|Balance|Flyvehøjde|Foiling)/, 'Skøde']);
  // The readings have no pictures and nothing to press: the anchor is on the key line.
  await expect(slim.locator('.slim-reading svg')).toHaveCount(0);
  await expect(slim.getByRole('button')).toHaveCount(0); await expect(page.locator('.key-line [data-key=R]')).toBeVisible();
  const narrow = await slim.boundingBox(), screen = page.viewportSize();
  expect(Math.abs(narrow.x + narrow.width / 2 - screen.width / 2)).toBeLessThan(2);
  expect(narrow.height).toBeLessThan(60); expect(narrow.y + narrow.height).toBeLessThanOrEqual(screen.height);
  await tab.click();
  await expect(slim).toBeHidden(); await expect(dock).toBeHidden();
  // F brings the whole dock out with the sails, and Esc puts it away again.
  await page.keyboard.press('KeyF');
  await expect(dock).toBeVisible(); await expect(page.locator('#gearDials [data-dial=sail-main]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dock).toBeHidden(); await expect(tab).toHaveAttribute('aria-expanded', 'false');
  // A tool's own controls still open, inside the screen.
  await page.keyboard.press('KeyG');
  const fold = page.locator('#gearFold');
  if (await fold.isVisible()) {
    const box = await fold.boundingBox(), size = page.viewportSize();
    expect(box.y).toBeGreaterThan(0); expect(box.y + box.height).toBeLessThanOrEqual(size.height);
  }
  await page.keyboard.press('ArrowRight', { delay: 300 });
  expect(await page.evaluate(() => Math.abs(SAILING_GAME.state.helmTarget ?? SAILING_GAME.state.rudder))).toBeGreaterThan(0);
  // Esc shuts the menu and the dock is away again. 7 is then the dock's own key:
  // inside a menu only 4, 5 and 6 pick.
  await page.keyboard.press('Escape');
  await expect(dock).toBeHidden(); await expect(tab).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Digit7');
  await expect(dock).toBeVisible(); await expect(tab).toHaveAttribute('aria-expanded', 'true');
});

test('the button for the dock keeps its place in the menu in all three stages', async ({ browser }) => {
  for (const [width, height, touch] of [[1440, 900], [800, 600], [390, 844, true], [844, 390, true]]) {
    const context = await browser.newContext({ viewport: { width, height }, ...(touch ? { hasTouch: true, isMobile: true } : {}) }), page = await context.newPage();
    await sail(page, 'yacht');
    const button = page.locator('.tools #dockToggle'), first = await button.boundingBox();
    expect(Math.min(first.width, first.height)).toBeGreaterThanOrEqual(44);
    for (let stage = 0; stage < 3; stage++) {
      await button.click(); await page.clock.runFor(300);
      expect(await button.boundingBox()).toEqual(first);
      // Nothing lies over it, the menu least of all.
      expect(await button.evaluate(b => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })).toBe(true);
    }
    await context.close();
  }
});

test('on a phone the steering keys stay when the dock is narrow and when it is put away', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), page = await context.newPage();
  await sail(page, 'laser');
  for (const stage of ['narrow', 'away']) {
    await page.locator('#dockToggle').tap(); await page.clock.runFor(300);
    await expect(page.locator('#speedCard')).toBeHidden();
    for (const id of ['steerLeftKey', 'steerRightKey', 'haulKey', 'easeKey']) await expect(page.locator('#' + id)).toBeVisible();
    if (stage === 'away') { await expect(page.locator('#slimDock')).toBeHidden(); continue; }
    const slim = await page.locator('#slimDock').boundingBox(), key = await page.locator('#steerLeftKey').boundingBox();
    expect(slim.x).toBeGreaterThanOrEqual(0); expect(slim.x + slim.width).toBeLessThanOrEqual(390);
    expect(slim.y + slim.height).toBeLessThanOrEqual(key.y);
  }
  await page.locator('#dockToggle').tap();
  await expect(page.locator('#speedCard')).toBeVisible();
  await context.close();
});
