const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: '34177' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function board(page) {
  await page.goto('http://127.0.0.1:34177');
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(() => {
    // An own berth in open water keeps this test apart from the harbour map.
    for (const p of SeaChart.ports) delete p.ferryBerth;
    SeaChart.ports.find(p => p.id === 'faaborg-havn').ferryBerth = { x: 0, y: -13000, heading: -1, quayX: -3.8, quayY: -12994 };
    // The bollards of the harbours stand where the map has a quay, so this berth brings its own two.
    const near = SailingWorld.mooringsNear;
    SailingWorld.mooringsNear = (x, y) => Math.hypot(x, y + 13000) < 30 ? [-1, 1].map(ferry => ({ x: -3.8 + Math.sin(-1) * ferry * 3.4, y: -12994 - Math.cos(-1) * ferry * 3.4, height: 1.64, ferry })) : near(x, y);
    const pick = document.getElementById('introBoat');
    pick.value = 'ferry'; pick.onchange();
  });
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.motor?.moored);
}
const motor = page => page.evaluate(() => { const m = SAILING_GAME.state.motor; return { shaft: m.shaft, ramp: m.ramp, moored: m.moored, passengers: m.passengers, bow: m.bow, throttle: m.throttle }; });

test('the ferry starts at the quay and leaves on the bridge controls', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await board(page);
  await expect(page.locator('#gearDials [data-dial=ramp]')).toBeVisible();
  await expect(page.locator('#sheetControl')).toBeHidden();
  await expect.poll(async () => (await motor(page)).passengers, { timeout: 15000 }).toBeGreaterThan(1);
  await page.keyboard.press('KeyF'); await page.keyboard.press('Digit4');
  await expect.poll(async () => (await motor(page)).ramp, { timeout: 25000 }).toBe(0);
  await page.keyboard.press('Digit5');
  await expect.poll(async () => (await motor(page)).moored).toBe(null);
  await page.locator('#haulKey').hover();
  await page.mouse.down(); await page.waitForTimeout(500); await page.mouse.up();
  await expect(page.locator('#bridgeOrder')).toContainText('Frem');
  await expect.poll(async () => (await motor(page)).shaft).toBeGreaterThan(.1);
  await page.keyboard.press('KeyN');
  await expect(page.locator('#bridgeOrder')).toContainText('Neutral');
  await page.keyboard.down('KeyE');
  await expect.poll(async () => (await motor(page)).bow).toBe(-1);
  await page.keyboard.up('KeyE');
  await expect.poll(async () => (await motor(page)).bow).toBe(0);
  expect(errors).toEqual([]);
});

test('power ahead at the quay only says what to do first; the player casts off, then she goes out', async ({ page }) => {
  await board(page);
  const from = await page.evaluate(() => [SAILING_GAME.state.x, SAILING_GAME.state.y]);
  // Her two lines are ropes like those of the other boats, and hang from her to the quay.
  const lines = () => page.evaluate(() => { let n = 0; SAILING_GAME.scene.scene.traverse(o => { if (o.name === 'mooring-line' && o.visible) n++; }); return n; });
  expect(await lines()).toBe(2);
  // The lever alone never casts off or raises the ramp (owner, 29 Dec): it says how.
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowUp');
  await expect(page.locator('#toast')).toContainText(/først \(F [45]\)/);
  await page.waitForTimeout(1000);
  expect((await motor(page)).moored).not.toBe(null);
  expect(await lines()).toBe(2);
  await page.keyboard.press('KeyN');
  // Ramp up and lines in by hand, and then she goes.
  await page.keyboard.press('KeyF'); await page.keyboard.press('Digit4');
  await expect.poll(async () => (await motor(page)).ramp, { timeout: 25000 }).toBe(0);
  await page.keyboard.press('Digit5');
  await expect.poll(async () => (await motor(page)).moored).toBe(null);
  await page.keyboard.press('Escape');
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowUp');
  await expect.poll(async () => page.evaluate(([x, y]) => Math.hypot(SAILING_GAME.state.x - x, SAILING_GAME.state.y - y), from), { timeout: 25000 }).toBeGreaterThan(4);
  expect(await lines()).toBe(0);
});

test('the lever stops at neutral, and sailing boats keep their own dock', async ({ page }) => {
  await board(page);
  for (const key of ['KeyF', 'Digit4', 'Digit5', 'Escape']) await page.keyboard.press(key);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(700); await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowDown');
  await expect(page.locator('#bridgeOrder')).toContainText('Neutral');
  await page.waitForTimeout(500);
  await expect(page.locator('#bridgeOrder')).toContainText('Neutral');
  await page.keyboard.up('ArrowDown');
  await page.keyboard.down('ArrowDown');
  await expect(page.locator('#bridgeOrder')).toContainText('Bak');
  await page.keyboard.up('ArrowDown');
  await page.evaluate(() => document.querySelector('[data-boat="yacht"]').click());
  await expect(page.locator('#gearDials [data-dial=ramp]')).toHaveCount(0);
  await expect(page.locator('#sheetControl')).toBeVisible();
});

test('the lever runs smoothly in per cent, and the brake brings her to rest by herself', async ({ page }) => {
  test.setTimeout(120000);
  await board(page);
  for (const key of ['KeyF', 'Digit4', 'Digit5', 'Escape']) await page.keyboard.press(key);
  const lever = await page.evaluate(() => {
    const bridge = Object.create(TackFerryBridge.prototype), dt = 1 / 60, seen = [];
    Object.assign(bridge, { order: { throttle: 0 }, taps: [1], held: new Set(), leverHeld: 0 });
    bridge.control(1, dt); bridge.control(0, dt);
    const tap = bridge.order.throttle;
    for (let i = 0; i < 66; i++) { bridge.control(1, dt); seen.push(bridge.order.throttle); }
    const full = seen.at(-1), step = Math.max(...seen.map((v, i) => v - (seen[i - 1] ?? tap)));
    for (let i = 0; i < 90; i++) bridge.control(-1, dt);
    return { tap, full, step, neutral: bridge.order.throttle };
  });
  expect(lever.tap).toBeGreaterThan(.01); expect(lever.tap).toBeLessThan(.04);
  expect(lever.step).toBeLessThan(.025);
  expect(lever.full).toBe(1);
  expect(lever.neutral).toBe(0);
  await page.evaluate(() => { const s = SAILING_GAME.state; s.x = 0; s.y = -13300; s.vx = 2 * Math.cos(s.theta); s.vy = 2 * Math.sin(s.theta); });
  await page.keyboard.press('KeyN');
  await expect(page.locator('#bridgeOrder')).toHaveText('Neutral · glider');
  await page.keyboard.press('KeyX');
  await expect(page.locator('#bridgePanel [data-stand]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#bridgeOrder')).toHaveText('Bremser');
  const began = await page.evaluate(() => SAILING_GAME.state.time);
  await expect(page.locator('#bridgePanel [data-stand]')).toHaveAttribute('aria-pressed', 'false', { timeout: 90000 });
  // Her own time, for a busy machine shows it slowly.
  expect(await page.evaluate(() => SAILING_GAME.state.time) - began).toBeLessThan(25);
  await expect(page.locator('#bridgeOrder')).toContainText('Neutral');
  expect(await page.evaluate(() => { const s = SAILING_GAME.state; return Math.abs(s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta)); })).toBeLessThan(.4);
});

test('the ferry starts made fast in Faaborg, in a chosen harbour at its quay, and elsewhere where she is put', async ({ page }) => {
  // A place saved for the sailing boats is not hers.
  await page.addInitScript(() => localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ personal: { startLocation: { x: -1500, y: -2420, mapVersion: '' } } })));
  await page.goto('http://127.0.0.1:34177');
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(() => { const pick = document.getElementById('introBoat'); pick.value = 'ferry'; pick.onchange(); });
  await page.click('#startButton');
  const place = () => page.evaluate(() => {
    const s = SAILING_GAME.state, b = SailingFerry.berths().find(b => b.id === s.motor.moored);
    return { moored: s.motor.moored, off: b ? Math.hypot(s.x - b.x, s.y - b.y) : null, x: s.x, y: s.y };
  });
  await expect.poll(async () => (await place()).moored).toBe('faaborg-havn');
  const choose = id => page.evaluate(id => {
    document.getElementById('startLocationButton').click();
    const preset = document.getElementById('startLocationPreset'); preset.value = id; preset.onchange({ target: preset });
    const status = document.getElementById('startLocationStatus').textContent;
    document.getElementById('startAtLocation').click();
    return status;
  }, id);
  for (const [id, berth, name] of [['bjorno', 'bjorno-havn', 'Bjørnø'], ['dyreborg', 'dyreborg-havn', 'Dyreborg'], ['default', 'faaborg-havn', 'Faaborg']]) {
    expect(await choose(id)).toBe('Fortøjet i ' + name + ' havn');
    const at = await place();
    expect(at.moored).toBe(berth); expect(at.off).toBeLessThan(1);
  }
  await choose('open');
  // Her engine starts with the first step at sea.
  await page.waitForFunction(() => SAILING_GAME.state.motor);
  const free = await place();
  expect(free.moored).toBe(null);
  expect(Math.hypot(free.x + 1500, free.y + 2420)).toBeLessThan(120);
  // Picking the ferry again brings her back to Faaborg.
  await page.evaluate(() => { document.querySelector('[data-boat="laser"]').click(); document.querySelector('[data-boat="ferry"]').click(); });
  expect((await place()).moored).toBe('faaborg-havn');
});
