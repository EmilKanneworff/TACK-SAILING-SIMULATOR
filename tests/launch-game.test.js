// Starting on land in the game itself: the choice, the keys, the panel, the
// cameras, and the hand-over to the helm.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34660 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function open(page, { land = true, boat = 'rib', difficulty = 'easy' } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(({ boat, difficulty }) => {
    const set = (id, value) => { const e = document.getElementById(id); e.value = value; e.onchange(); };
    set('introBoat', boat); set('introDifficulty', difficulty);
  }, { boat, difficulty });
  if (land) await page.selectOption('#introLaunch', 'land');
  await page.click('#startButton');
  return errors;
}
const tow = page => page.evaluate(() => { const t = SAILING_GAME.state.tow; return t && { lashed: t.lashed, strap: t.strap.on, park: t.car.park, speed: t.car.speed, steer: t.car.steer, stage: t.stage, aboard: t.aboard, share: t.share }; });

test('only a boat with a trailer can begin on land, and the choice is remembered', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME);
  const pick = id => page.evaluate(id => { const e = document.getElementById('introBoat'); e.value = id; e.onchange(); }, id);
  const row = page.locator('.intro-launch');
  for (const id of ['laser', 'yacht', 'ferry', 'ac75']) { await pick(id); await expect(row).toBeHidden(); }
  await pick('rib'); await expect(row).toBeVisible();
  await expect(page.locator('#introLaunch')).toHaveValue('water');
  await page.selectOption('#introLaunch', 'land');
  await expect(page.locator('#introLaunchHelp')).toContainText('rampen i Faaborg');
  await page.reload(); await page.waitForFunction(() => window.SAILING_GAME); await pick('rib');
  await expect(page.locator('#introLaunch')).toHaveValue('land');
  // Another boat still begins on the water.
  await pick('laser'); await page.click('#startButton');
  expect(await tow(page)).toBeFalsy();
  await expect(page.locator('#launchPanel')).toBeHidden();
  expect(errors).toEqual([]);
});

// What E would do next, and whether it can.
const next = page => page.evaluate(() => { const s = SAILING_GAME.state, n = s.tow && SailingTow.next(s); return n && n.id + (n.ok ? '' : ' ' + n.why); });
// A shorter way: the trailer stands on the ramp with the lashings off.
const onRamp = (page, u, boat = 'rib') => page.evaluate(([u, boat]) => { const s = SAILING_GAME.state; SailingTow.begin(s, boat, { place: { u, v: 0, turn: 0 } }); s.tow.lashed = false; }, [u, boat]);

test('the whole launch by keys: E does each step, from the yard to open water', async ({ page }) => {
  test.setTimeout(240000);
  const errors = await open(page);
  const title = page.locator('.launch-now b'), count = page.locator('.launch-now small'), act = page.locator('.launch-act'), toast = page.locator('#toast');
  await expect(page.locator('#sailingDock')).toBeHidden();
  await expect(count).toHaveText('Trin 1 af 11'); await expect(title).toHaveText('Kør til rampen'); await expect(act).toHaveText(/Slip håndbremsen/);
  await expect(page.locator('.lamps .park')).toHaveClass(/on/); await expect(page.locator('.gear b')).toHaveText('P');
  await page.keyboard.press('KeyE'); await expect(page.locator('.lamps .park')).not.toHaveClass(/on/);
  await page.keyboard.press('KeyE'); await expect(toast).toContainText('Bak hen til rampen');
  await page.keyboard.down('ArrowDown'); await expect(title).toHaveText('Stop før rampen', { timeout: 40000 }); await expect(page.locator('.gear b')).toHaveText('R'); await page.keyboard.up('ArrowDown');
  await page.keyboard.press('KeyE'); await expect(title).toHaveText('Løsn surringerne', { timeout: 20000 });
  await page.keyboard.press('KeyE'); await expect(title).toHaveText('Bak ned ad rampen', { timeout: 20000 });
  // Nearer the water, so the test need not drive the whole way.
  await onRamp(page, 16);
  await expect(act).toHaveText(/Slip håndbremsen/); await page.keyboard.press('KeyE'); await expect(act).toHaveText(/Bak med/); await page.keyboard.press('KeyE'); await expect(toast).toContainText('Bak længere ned');
  await page.keyboard.down('ArrowDown'); await expect(title).toHaveText('Træk håndbremsen', { timeout: 40000 }); await page.keyboard.up('ArrowDown');
  await page.keyboard.press('Space'); await expect(title).toHaveText('Løsn strop og spil', { timeout: 20000 });
  await act.click(); await expect(title).toHaveText('Båden glider ud', { timeout: 20000 });
  await page.keyboard.press('KeyE'); await expect(toast).toContainText('glider af');
  await expect.poll(() => next(page), { timeout: 90000 }).toBe('board');
  await page.keyboard.press('KeyE'); await expect(title).toHaveText('Sænk motorerne', { timeout: 20000 });
  // The boat's own panel and keys, and nothing of the car.
  await expect(page.locator('#craftLever')).toBeVisible(); await expect(page.locator('#launchPanel')).toHaveClass(/aboard/); await expect(page.locator('.launch-boat')).toBeVisible(); await expect(page.locator('.launch-dash')).toBeHidden();
  const car = await page.evaluate(() => { const c = SAILING_GAME.state.tow.car; return [c.x, c.y]; });
  await page.keyboard.down('ArrowUp'); await expect(toast).toContainText('Sænk motorerne først'); await page.waitForTimeout(900); await page.keyboard.up('ArrowUp');
  expect(await page.evaluate(() => { const c = SAILING_GAME.state.tow.car; return [c.x, c.y]; })).toEqual(car);
  expect(await page.evaluate(() => SAILING_GAME.state.motor.order)).toBe(0);
  await page.keyboard.press('KeyE'); await expect.poll(() => next(page), { timeout: 40000 }).toBe('start');
  await page.keyboard.press('KeyE'); await expect(title).toHaveText('Kast linen los', { timeout: 20000 });
  // Back to the car and aboard again.
  await page.keyboard.press('KeyQ'); await expect(page.locator('.launch-dash')).toBeVisible(); await expect(page.locator('#craftLever')).toBeHidden();
  await page.keyboard.press('KeyE'); await expect(title).toHaveText('Start motoren', { timeout: 20000 });
  await page.keyboard.press('KeyE'); await expect(title).toHaveText('Kast linen los', { timeout: 20000 });
  await page.keyboard.press('KeyE'); await expect(title).toHaveText('Sejl', { timeout: 20000 });
  // Now the keys are the boat's. She slid off stern first, so she backs out.
  await page.keyboard.down('ArrowDown'); await page.waitForTimeout(700); await page.keyboard.up('ArrowDown');
  await expect.poll(() => page.evaluate(() => { const s = SAILING_GAME.state; return SailingSlipway.local(s.x, s.y).u; }), { timeout: 60000 }).toBeGreaterThan(45);
  await expect(page.locator('#launchPanel')).toBeHidden({ timeout: 30000 });
  await expect.poll(() => page.evaluate(() => SAILING_GAME.state.tow.parked), { timeout: 90000 }).toBe(true);
  expect(errors).toEqual([]);
});

test('the hand brake is the driver\'s: gas does not let it go, and it is heard and seen', async ({ page }) => {
  const errors = await open(page);
  await page.keyboard.down('ArrowDown');
  await expect(page.locator('#toast')).toContainText('Slip håndbremsen'); await expect(page.locator('.launch-now b')).toHaveText('Slip håndbremsen'); await expect(page.locator('.lamps .park')).toHaveClass(/held/);
  await page.waitForTimeout(600); expect((await tow(page)).speed).toBe(0); expect((await tow(page)).park).toBe(true);
  await page.keyboard.up('ArrowDown');
  await page.keyboard.press('Space'); await expect.poll(() => page.evaluate(() => TackLaunch.now.small?.last)).toBe('brakeOff');
  await page.keyboard.press('Space'); await expect.poll(() => page.evaluate(() => TackLaunch.now.small?.last)).toBe('brakeOn');
  // Off on the ramp she rolls slowly, and the panel says so.
  await onRamp(page, 6); await page.keyboard.press('Space'); await expect.poll(async () => (await tow(page)).speed, { timeout: 15000 }).toBeLessThan(-.2);
  await expect(page.locator('.launch-now p')).toContainText('ruller');
  expect(errors).toEqual([]);
});

test('brake, camera, pause, again and past the harbour', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await open(page, { difficulty: 'hard' });
  const brake = page.locator('[data-do=brake]'), view = page.locator('[data-do=view] span');
  await expect(brake).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Space');
  await expect(brake).toHaveAttribute('aria-pressed', 'false');
  for (const name of ['Oppefra', 'Bakkamera', 'Fra broen', 'Følg bilen', 'Oppefra', 'Bakkamera']) { await page.keyboard.press('KeyC'); await expect(view).toHaveText(name); }
  // The reversing camera draws where the trailer goes, its angle, and the depth.
  const guide = page.locator('#launchGuide');
  await expect(guide).toBeVisible(); await expect(guide).toContainText('Vinkel'); await expect(guide).toContainText('På land');
  await expect(guide.locator('.far')).toHaveAttribute('d', /^M[\d.-]+ [\d.-]+L/);
  // On Hard the wheel is the player's own, also in reverse.
  await page.keyboard.down('ArrowDown'); await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await tow(page)).steer, { timeout: 15000 }).toBeGreaterThan(.4);
  await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowDown');
  await page.click('[data-do=again]');
  await expect.poll(async () => Math.abs((await tow(page)).steer)).toBeLessThan(.02);
  await page.click('[data-do=skip]');
  await expect(page.locator('#launchPanel')).toBeHidden(); await expect(guide).toBeHidden();
  expect(await tow(page)).toBeFalsy();
  expect(await page.evaluate(() => SailingWorld.heightAt(SAILING_GAME.state.x, SAILING_GAME.state.y))).toBeLessThan(-1);
  // The next start is on land again.
  await page.keyboard.press('KeyR');
  await expect(page.locator('#launchPanel')).toBeVisible();
  expect(errors).toEqual([]);
});

test('again and past the harbour work on every step, and nobody is ever stuck', async ({ page }) => {
  test.setTimeout(200000);
  const errors = await open(page), at = async (u, set) => { await page.evaluate(([u, set]) => { const s = SAILING_GAME.state; SailingTow.begin(s, 'rib', { place: { u, v: 0, turn: 0 } }); Object.assign(s.tow, { lashed: false }, set); if (set?.off) { s.tow.strap.on = false; Object.assign(s.tow.line, { on: true, length: 30 }); } }, [u, set]); };
  for (const [name, u, set] of [['back', 5], ['strap', 19], ['slide', 19, { off: true }], ['aboard', 19, { off: true, aboard: true, stage: 'aboard' }], ['started', 19, { off: true, aboard: true, lowered: true, started: true, stage: 'aboard' }]]) {
    await at(u, set); await page.waitForTimeout(250);
    await page.keyboard.press('KeyR');
    await expect.poll(async () => { const t = await tow(page); return t && t.lashed && t.strap && t.park && !t.aboard; }, { message: 'Prøv igen: ' + name }).toBe(true);
    await at(u, set); await page.waitForTimeout(250);
    await page.click('[data-do=skip]'); await expect(page.locator('#launchPanel')).toBeHidden(); expect(await tow(page), 'Spring over: ' + name).toBeFalsy();
    await page.keyboard.press('KeyR'); await expect(page.locator('#launchPanel')).toBeVisible();
  }
  // An engine full of water: E begins again.
  await page.evaluate(() => { SAILING_GAME.state.tow.car.stalled = true; }); await expect(page.locator('.launch-now b')).toHaveText('Vand i motoren');
  await page.keyboard.press('KeyE'); await expect.poll(() => page.evaluate(() => SAILING_GAME.state.tow.car.stalled)).toBe(false);
  expect(errors).toEqual([]);
});

test('a boat already afloat goes back on land by a button under Havn', async ({ page }) => {
  const errors = await open(page, { land: false });
  await expect(page.locator('#launchPanel')).toBeHidden();
  const land = page.locator('#gearFold button', { hasText: 'Fra land' });
  await page.keyboard.press('KeyH');
  await land.click();
  await expect(page.locator('#launchPanel')).toBeVisible();
  expect((await tow(page)).lashed).toBe(true);
  // Again starts on land again, and past the harbour ends it.
  await page.keyboard.press('KeyR');
  await expect(page.locator('#launchPanel')).toBeVisible();
  // It was asked for this boat only: the next one begins where the start page says.
  const change = boat => page.evaluate(b => document.querySelector(`[data-boat="${b}"]`).click(), boat);
  await change('jetski'); await page.waitForFunction(() => SAILING_GAME.state.boatId === 'jetski');
  await expect(page.locator('#launchPanel')).toBeHidden();
  await change('rib'); await page.waitForFunction(() => SAILING_GAME.state.boatId === 'rib');
  await page.keyboard.press('KeyH'); await land.click();
  await page.click('[data-do=skip]');
  await expect(page.locator('#launchPanel')).toBeHidden();
  // The choice on the start page is the player's own, so the next start is afloat.
  await expect(page.locator('#introLaunch')).toHaveValue('water');
  await page.keyboard.press('KeyR');
  await expect.poll(() => page.evaluate(() => SAILING_GAME.state.time)).toBeGreaterThan(.2);
  expect(await tow(page)).toBeFalsy();
  // A boat without a trailer has no such button.
  await page.evaluate(() => { const e = document.getElementById('introBoat'); e.value = 'yacht'; e.onchange(); });
  await page.keyboard.press('KeyR'); await page.keyboard.press('KeyH');
  await expect(page.locator('#gearFold')).toBeVisible();
  await expect(land).toHaveCount(0);
  expect(errors).toEqual([]);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('every button is there and big enough for a thumb', async ({ page }) => {
    const errors = await open(page);
    const panel = await page.locator('#launchPanel').boundingBox();
    expect(panel.x).toBeGreaterThanOrEqual(0); expect(panel.x + panel.width).toBeLessThanOrEqual(390); expect(panel.y + panel.height).toBeLessThanOrEqual(844);
    expect(panel.height).toBeLessThan(844 * .45);
    for (const key of await page.locator('.launch-drive button').all()) { const box = await key.boundingBox(); expect(box.height).toBeGreaterThanOrEqual(44); expect(box.width).toBeGreaterThanOrEqual(44); }
    // The whole drive by thumb.
    test.setTimeout(120000);
    await page.locator('.launch-act').tap(); const box = await page.locator('.launch-drive [data-hold=ArrowDown]').boundingBox(), finger = await page.context().newCDPSession(page);
    await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
    await expect(page.locator('.launch-now b')).toHaveText('Stop før rampen', { timeout: 40000 });
    await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.locator('.launch-act').tap(); await expect(page.locator('.launch-now b')).toHaveText('Løsn surringerne', { timeout: 20000 });
    await page.locator('.launch-act').tap(); await expect(page.locator('.launch-now b')).toHaveText('Bak ned ad rampen', { timeout: 20000 });
    expect(errors).toEqual([]);
  });
});
