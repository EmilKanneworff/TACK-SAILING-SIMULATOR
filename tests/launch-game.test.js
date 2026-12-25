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

test('the whole launch by keys, from the lashings to the helm', async ({ page }) => {
  test.setTimeout(150000);
  const errors = await open(page);
  const title = page.locator('.launch-now b'), act = page.locator('.launch-act');
  await expect(page.locator('#launchPanel')).toBeVisible();
  await expect(page.locator('#sailingDock')).toBeHidden();
  await expect(title).toHaveText('Løsn surringerne');
  await page.keyboard.press('KeyE');
  await expect(title).toHaveText('Bak ned ad rampen', { timeout: 20000 });
  // Nearer the water, so the test need not drive the whole way.
  await page.evaluate(() => { const s = SAILING_GAME.state, old = s.tow; SailingTow.begin(s, 'rib', { place: { u: 16, v: 0, turn: 0 } }); s.tow.lashed = false; });
  await page.keyboard.down('ArrowDown');
  await expect(title).toHaveText('Dybt nok. Træk håndbremsen', { timeout: 40000 });
  await page.keyboard.up('ArrowDown');
  await expect.poll(async () => Math.abs((await tow(page)).speed)).toBeLessThan(.03);
  // The strap waits for the brake.
  await page.keyboard.press('KeyE');
  await expect(page.locator('#toast')).toContainText('håndbremsen');
  await page.keyboard.press('Space');
  await expect(title).toHaveText('Løsn stroppen');
  await act.click();
  await expect.poll(async () => (await tow(page)).stage, { timeout: 60000 }).toBe('afloat');
  await expect(title).toHaveText('Gå om bord');
  await page.keyboard.press('KeyE');
  await expect(page.locator('#launchPanel')).toBeHidden({ timeout: 20000 });
  await expect(page.locator('#craftLever')).toBeVisible();
  // Now the same keys belong to the boat.
  await page.waitForFunction(() => SAILING_GAME.state.motor.engines.every(e => e.rpm > 400), null, { timeout: 20000 });
  await page.keyboard.down('ArrowUp');
  await expect(page.locator('#craftOrder')).toContainText('Frem');
  // The bow line comes off when power is given, and she sails away from the jetty.
  await expect.poll(() => page.evaluate(() => SAILING_GAME.state.tow.line.on)).toBe(false);
  await expect(page.locator('#toast')).toContainText('Linen er kastet los');
  await page.keyboard.up('ArrowUp');
  // She slid off stern first, so she has to back out.
  await page.click('#craftLever .lever-stop'); await page.keyboard.down('ArrowDown'); await page.waitForTimeout(700); await page.keyboard.up('ArrowDown');
  await expect.poll(() => page.evaluate(() => { const s = SAILING_GAME.state; return SailingSlipway.local(s.x, s.y).u; }), { timeout: 60000 }).toBeGreaterThan(45);
  expect(errors).toEqual([]);
});

test('brake, camera, pause, again and past the harbour', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await open(page, { difficulty: 'hard' });
  const brake = page.locator('[data-do=brake]'), view = page.locator('[data-do=view] span');
  await expect(brake).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Space');
  await expect(brake).toHaveAttribute('aria-pressed', 'false');
  const time = await page.evaluate(() => SAILING_GAME.state.time);
  await expect.poll(() => page.evaluate(() => SAILING_GAME.state.time)).toBeGreaterThan(time);
  for (const name of ['Oppefra', 'Bakkamera', 'Fra broen', 'Bag bilen']) { await page.keyboard.press('KeyC'); await expect(view).toHaveText(name); }
  // On Hard the wheel is the player's own, also in reverse.
  await page.keyboard.down('ArrowDown'); await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await tow(page)).steer, { timeout: 15000 }).toBeGreaterThan(.4);
  await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowDown');
  await page.click('[data-do=again]');
  await expect.poll(async () => Math.abs((await tow(page)).steer)).toBeLessThan(.02);
  await page.click('[data-do=skip]');
  await expect(page.locator('#launchPanel')).toBeHidden();
  expect(await tow(page)).toBeFalsy();
  expect(await page.evaluate(() => SailingWorld.heightAt(SAILING_GAME.state.x, SAILING_GAME.state.y))).toBeLessThan(-1);
  // The next start is on land again.
  await page.keyboard.press('KeyR');
  await expect(page.locator('#launchPanel')).toBeVisible();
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
    await page.locator('.launch-act').tap();
    await expect(page.locator('.launch-now b')).toHaveText('Bak ned ad rampen', { timeout: 20000 });
    expect(errors).toEqual([]);
  });
});
