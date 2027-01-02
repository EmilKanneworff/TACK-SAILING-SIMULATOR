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

// Start forfra, Tip and the like wait under Mere.
const more = async (page, what) => { await page.click('.launch-more>summary'); await page.click(`[data-do=${what}]`); };
// The winch is slackened from the car's group on H, by holding 4 until she
// floats and the hook comes off.
const closeGroup = page => page.evaluate(() => TackKeyGroups.now.close());
// H opens the car's gear, six to a page: Slæk spil is the fourth, on 7.
const slacken = async page => { await closeGroup(page); await page.keyboard.press('KeyH'); await page.keyboard.down('Digit7'); await expect.poll(async () => (await tow(page)).strap, { timeout: 40000 }).toBe(false); await page.keyboard.up('Digit7'); };
async function open(page, { land = true, boat = 'rib', difficulty = 'easy' } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(({ boat, difficulty }) => {
    const set = (id, value) => { const e = document.getElementById(id); e.value = value; e.onchange(); };
    document.querySelector('#boatPicker [data-boat="' + boat + '"]').click(); set('introDifficulty', difficulty);
  }, { boat, difficulty });
  if (land) await page.selectOption('#introLaunch', land === true ? 'land' : land);
  await page.click('#startButton');
  return errors;
}
const tow = page => page.evaluate(() => { const t = SAILING_GAME.state.tow; return t && { lashed: t.lashed, strap: t.strap.on, way: t.strap.way, length: t.strap.length, line: t.line.on, tilted: t.tilted, hitched: t.hitched, park: t.car.park, speed: t.car.speed, steer: t.car.steer, aboard: t.aboard, started: t.started, off: t.off, share: t.share, work: t.work?.id ?? null }; });

test('only a boat with a trailer can begin on land, and the choice is remembered', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME);
  const pick = id => page.evaluate(id => { document.querySelector('#boatPicker [data-boat="'+id+'"]').click(); }, id);
  const row = page.locator('.intro-launch');
  for (const id of ['laser', 'yacht', 'ferry', 'ac75']) { await pick(id); await expect(row).toBeHidden(); }
  await pick('rib'); await expect(row).toBeVisible();
  await expect(page.locator('#introLaunch')).toHaveValue('water');
  await page.selectOption('#introLaunch', 'land');
  await expect(page.locator('#introLaunchHelp')).toContainText('i Faaborg');
  await page.reload(); await page.waitForFunction(() => window.SAILING_GAME); await pick('rib');
  await expect(page.locator('#introLaunch')).toHaveValue('land');
  // Another boat still begins on the water.
  await pick('laser'); await page.click('#startButton');
  expect(await tow(page)).toBeFalsy();
  await expect(page.locator('#launchPanel')).toBeHidden();
  expect(errors).toEqual([]);
});

test('up in the town the map shows the way, and the full panel waits by the slipway', async ({ page }) => {
  const errors = await open(page, { land: false });
  await page.reload(); await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="jetski"]').click(); });
  await page.selectOption('#introLaunch', 'town'); await expect(page.locator('#introLaunchHelp')).toContainText('ned gennem Faaborg');
  await page.click('#startButton'); const panel = page.locator('#launchPanel');
  await expect(panel).toHaveClass(/driving/); await expect(page.locator('.launch-way b')).toHaveText(/Til venstre/); await expect(page.locator('.launch-way span')).toHaveText(/Rampen er \d+ m væk/);
  await expect(page.locator('.launch-gear')).toBeHidden(); expect(await page.locator('.launch-plan .houses').getAttribute('d')).toContain('M');
  // The arrows drive, and the map turns with the car.
  await page.keyboard.press('Space'); await page.keyboard.down('ArrowUp');
  await expect.poll(() => page.evaluate(() => SAILING_GAME.state.tow.car.speed), { timeout: 20000 }).toBeGreaterThan(2); await page.keyboard.up('ArrowUp');
  expect(await page.locator('.launch-plan .turn').getAttribute('transform')).toMatch(/^rotate/);
  // By the slipway everything else is at hand again.
  await page.evaluate(() => { const s = SAILING_GAME.state; SailingTow.begin(s, s.boatId, { place: { u: -20, v: 0, turn: 0 } }); });
  await expect(panel).not.toHaveClass(/driving/); await expect(page.locator('.launch-gear')).toBeVisible(); await expect(page.locator('.launch-way')).toBeHidden();
  // Set back, she stands in the town once more, and the choice is remembered.
  await page.evaluate(() => document.querySelector('#restartButton').click()); await expect(panel).toHaveClass(/driving/);
  expect(errors).toEqual([]);
});

test('what the car can hit in the town is what is drawn there', async ({ page }) => {
  await page.goto('http://127.0.0.1:' + PORT); await page.waitForFunction(() => window.SAILING_GAME);
  const missing = await page.evaluate(() => {
    const port = SailingTown.port, M = TackHarbourModel; M.record(port); const built = M.build(THREE, port, 1); built.middle(); built.small();
    const known = [...SailingTown.STANDING.poles.map(q => q.slice(0, 2)), ...SailingTown.STANDING.things.map(q => q.slice(0, 2))], list = M.recorded();
    return { drawn: list.length, known: known.length, missing: list.filter(([x, y]) => !known.some(([a, b]) => Math.hypot(a - x, b - y) < .02)).length };
  });
  expect(missing.missing, 'kør scripts/record-town.cjs igen').toBe(0); expect(missing.known).toBe(missing.drawn);
});

// A shorter way: the trailer stands on the ramp.
const onRamp = (page, u, set = {}) => page.evaluate(([u, set]) => { const s = SAILING_GAME.state; SailingTow.begin(s, s.boatId, { place: { u, v: 0, turn: 0 } }); Object.assign(s.tow, set); }, [u, set]);
const loose = { lashed: false }, letGo = page => page.evaluate(() => { const t = SAILING_GAME.state.tow; t.lashed = t.strap.on = false; });
const out = page => page.evaluate(() => { const s = SAILING_GAME.state; return SailingSlipway.local(s.x, s.y).u; });

test('with the car stopped up by the car park, E takes him down to her, and the helm and the view go with him', async ({ page }) => {
  test.setTimeout(240000);
  const errors = await open(page);
  await onRamp(page, 17); await page.keyboard.press('Space'); await page.keyboard.down('ArrowDown');
  await expect(page.locator('.launch-depth')).toHaveClass(/deep/, { timeout: 40000 }); await page.keyboard.up('ArrowDown'); await page.keyboard.press('Space');
  await page.keyboard.press('KeyE'); await expect.poll(async () => { const t = await tow(page); return t.lashed || t.strap; }, { timeout: 20000 }).toBe(false);
  // Drive up off the ramp and leave her floating, then let the car park itself.
  await page.keyboard.press('Space'); await page.keyboard.down('ArrowUp'); await expect.poll(async () => (await tow(page)).off, { timeout: 30000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => { const s = SAILING_GAME.state, c = s.tow.car; return Math.hypot(s.x - c.x, s.y - c.y); }), { timeout: 40000 }).toBeGreaterThan(45);
  await page.keyboard.up('ArrowUp'); await expect.poll(async () => Math.abs((await tow(page)).speed), { timeout: 20000 }).toBeLessThan(.05);
  const far = await page.evaluate(() => { const s = SAILING_GAME.state, c = s.tow.car; return Math.hypot(s.x - c.x, s.y - c.y); });
  expect(far).toBeGreaterThan(32);
  await page.keyboard.press('KeyE'); await expect.poll(async () => (await tow(page)).aboard).toBe(true);
  await expect(page.locator('#craftLever')).toBeVisible(); await expect(page.locator('.launch-dash')).toBeHidden();
  // The view glides over to her, and the arrows drive her, not the car.
  const car = await page.evaluate(() => { const c = SAILING_GAME.state.tow.car; return [c.x, c.y]; });
  await page.waitForTimeout(2800); await page.keyboard.down('ArrowUp'); await page.waitForTimeout(900); await page.keyboard.up('ArrowUp');
  expect((await tow(page)).started).toBe(true);
  expect(await page.evaluate(() => { const c = SAILING_GAME.state.tow.car; return [c.x, c.y]; })).toEqual(car);
  const view = await page.evaluate(() => { const s = SAILING_GAME.state, cam = SAILING_GAME.scene.camera.position, root = SAILING_GAME.scene.boatRoot.position; return Math.hypot(cam.x - root.x, cam.z - root.z); });
  expect(view).toBeLessThan(40);
  expect(errors).toEqual([]);
});
test('the quick way by keys: back down, slacken the winch, B goes aboard, and the arrows sail', async ({ page }) => {
  test.setTimeout(240000);
  const errors = await open(page);
  const act = page.locator('.launch-act'), panel = page.locator('#launchPanel');
  await expect(page.locator('#sailingDock')).toBeHidden();
  await expect(page.locator('.launch-steps')).toHaveCount(0);
  await expect(act).toBeHidden(); await expect(page.locator('.launch-gear .gear-dial:visible')).toHaveCount(5); await expect(page.locator('.lamps .park')).toHaveClass(/on/); await expect(page.locator('.gear b')).toHaveText('P');
  await page.keyboard.press('Space'); await expect(page.locator('.lamps .park')).not.toHaveClass(/on/);
  await page.keyboard.down('ArrowDown'); await expect(page.locator('.gear b')).toHaveText('R', { timeout: 20000 }); await expect.poll(async () => (await tow(page)).speed, { timeout: 20000 }).toBeLessThan(-1);
  await page.keyboard.up('ArrowDown');
  // Nearer the water, so the test need not drive the whole way.
  await onRamp(page, 17); await page.keyboard.press('Space'); await page.keyboard.down('ArrowDown');
  await expect(page.locator('.launch-depth')).toHaveClass(/deep/, { timeout: 40000 }); await page.keyboard.press('Space');
  expect((await tow(page)).lashed).toBe(true);
  await slacken(page); expect((await tow(page)).line).toBe(true); await expect.poll(async () => (await tow(page)).off, { timeout: 40000 }).toBe(true);
  // The arrow is still down when the helm changes hands: neither car nor boat takes it.
  await page.keyboard.press('KeyB'); await expect.poll(async () => (await tow(page)).aboard).toBe(true);
  await page.waitForTimeout(900); expect((await tow(page)).started).toBe(false); expect(await page.evaluate(() => SAILING_GAME.state.motor.order)).toBe(0);
  await page.keyboard.up('ArrowDown');
  // The boat's own panel and keys, and only a slip of the car's.
  await expect(page.locator('#craftLever')).toBeVisible(); await expect(panel).toHaveClass(/aboard/); await expect(page.locator('.launch-dash')).toBeHidden(); await expect(act).toHaveText(/Gå til bilen/);
  // She may still be sliding on the wet ramp with her rear wheels locked.
  await expect.poll(async () => (await tow(page)).speed, { timeout: 20000 }).toBe(0);
  const car = () => page.evaluate(() => { const c = SAILING_GAME.state.tow.car; return [c.x, c.y, +c.steer.toFixed(6)]; }), stands = await car();
  // Starting leaves the engines tilted, so U lowers them first, also with them stopped.
  await page.keyboard.press('KeyU'); await expect.poll(() => page.evaluate(() => SAILING_GAME.state.motor.trim), { timeout: 30000 }).toBeLessThan(0);
  await page.waitForTimeout(200); await page.keyboard.down('ArrowDown'); await page.waitForTimeout(700); await page.keyboard.up('ArrowDown');
  expect((await tow(page)).started).toBe(true); await expect.poll(() => out(page), { timeout: 60000 }).toBeGreaterThan(40);
  expect(await car()).toEqual(stands);
  // Far enough out the slip goes away, and B is the choice of boat again.
  await page.evaluate(() => { const s = SAILING_GAME.state, w = SailingSlipway.world(60, 220); Object.assign(s, { x: w.x, y: w.y }); });
  await expect(panel).toBeHidden();
  await page.keyboard.press('KeyB'); await expect(page.locator('#boatPicker')).toBeVisible();
  expect(errors).toEqual([]);
});

test('every piece of gear has its own button and its place on H, in any order', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await open(page), gear = id => page.locator(`[data-gear=${id}]`).last(), on = async (id, value) => expect(gear(id)).toHaveAttribute('aria-pressed', String(value), { timeout: 15000 });
  // H opens the car's gear, six to a page on 4 to 9, and H again turns the page.
  const AT = { lashings: [0, 4], strap: [0, 5], in: [0, 6], out: [0, 7], line: [0, 8], engines: [0, 9], hitch: [1, 4] };
  const key = async id => { await closeGroup(page); for (let i = 0; i <= AT[id][0]; i++) await page.keyboard.press('KeyH'); return 'Digit' + AT[id][1]; };
  // What is seldom wanted waits under Mere.
  const click = async id => { if (id !== 'hitch') await page.click('.launch-more>summary'); await gear(id).click(); };
  for (const [id, was] of [['hitch', true], ['line', false], ['lashings', true], ['engines', true], ['strap', true]]) {
    await on(id, was); await page.keyboard.press(await key(id)); await on(id, !was);
    if (id !== 'line') { await click(id); await on(id, was); }
  }
  await click('line'); await on('line', false);
  // On dry land the winch does not let out, and says why.
  await onRamp(page, -12); await page.keyboard.down(await key('out')); await expect(page.locator('#toast')).toContainText('flyder ikke endnu'); expect((await tow(page)).way).toBe(0); await page.keyboard.up('Digit7'); await on('lashings', true);
  // The winch runs only while the key or the button is held. Letting out takes the lashings off.
  await onRamp(page, 19); await on('lashings', true); await expect(gear('out')).not.toHaveClass(/far/);
  await page.keyboard.down(await key('out')); await expect.poll(async () => (await tow(page)).way).toBe(-1); await on('lashings', false); await expect.poll(async () => (await tow(page)).length).toBeGreaterThan(.45); await page.keyboard.up('Digit7'); await expect.poll(async () => (await tow(page)).way).toBe(0);
  const box = await gear('in').boundingBox(); await page.mouse.move(box.x + 20, box.y + 8); await page.mouse.down(); await expect.poll(async () => (await tow(page)).way).toBe(1); await expect.poll(async () => (await tow(page)).lashed, { timeout: 20000 }).toBe(true); await page.mouse.up(); await expect.poll(async () => (await tow(page)).way).toBe(0);
  // What is out of reach says why, and nothing stops.
  await onRamp(page, -12, { lashed: false }); await letGo(page); await page.evaluate(() => { const s = SAILING_GAME.state, w = SailingSlipway.world(170, 0); Object.assign(s, { x: w.x, y: w.y, heave: .2 }); });
  await page.keyboard.press(await key('strap')); await expect(page.locator('#toast')).toContainText('Stroppen når ikke'); await page.keyboard.press('KeyB'); await expect(page.locator('#toast')).toContainText('For langt væk'); expect((await tow(page)).aboard).toBe(false);
  expect(errors).toEqual([]);
});

test('E and B hammered while she slides change over cleanly, and the car can always be reached again', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await open(page); await onRamp(page, 18.5); await letGo(page);
  for (let i = 0; i < 12; i++) { await page.keyboard.press(i % 3 ? 'KeyB' : 'KeyE'); await page.waitForTimeout(40 + i * 25); }
  const t = await tow(page); if (t.aboard) await page.keyboard.press('KeyB'); await expect.poll(async () => (await tow(page)).aboard).toBe(false);
  await expect(page.locator('.launch-dash')).toBeVisible(); await expect(page.locator('#craftLever')).toBeHidden();
  await page.keyboard.press('Space'); await expect.poll(async () => (await tow(page)).park).toBe(false); await page.keyboard.down('ArrowUp'); await expect.poll(async () => (await tow(page)).speed, { timeout: 20000 }).toBeGreaterThan(.5); await page.keyboard.up('ArrowUp');
  expect(errors).toEqual([]);
});

test('tips go away by themselves, come at most twice, and can be switched off for good', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await open(page), tip = page.locator('.launch-tip');
  await expect(tip).toHaveClass(/shown/); await expect(tip).not.toHaveClass(/shown/, { timeout: 15000 });
  await page.keyboard.press('Space'); await expect.poll(async () => (await tow(page)).park).toBe(false);
  await more(page, 'tips'); await expect(page.locator('[data-do=tips]')).toHaveAttribute('aria-pressed', 'false'); await onRamp(page, 19); await page.waitForTimeout(900); await expect(tip).not.toHaveClass(/shown/);
  await page.reload(); await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="rib"]').click(); }); await page.click('#startButton'); await expect(page.locator('#launchPanel')).toBeVisible(); await page.waitForTimeout(1200); await expect(tip).not.toHaveClass(/shown/); await expect(page.locator('[data-do=tips]')).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});

test('the hand brake is the driver\'s: gas does not let it go, and it is heard and seen', async ({ page }) => {
  const errors = await open(page), last = () => page.evaluate(() => TackLaunch.now.small?.last);
  await page.keyboard.down('ArrowDown');
  await expect(page.locator('#toast')).toContainText('Håndbremsen er trukket'); await expect(page.locator('.lamps .park')).toHaveClass(/held/);
  await page.waitForTimeout(600); expect((await tow(page)).speed).toBe(0); expect((await tow(page)).park).toBe(true);
  await page.keyboard.up('ArrowDown');
  await page.keyboard.press('Space'); await expect.poll(last).toBe('brakeOff');
  await page.keyboard.press('Space'); await expect.poll(last).toBe('brakeOn');
  // Off on the ramp she rolls slowly down, with nobody asking.
  await onRamp(page, 6); await page.keyboard.press('Space'); await expect.poll(async () => (await tow(page)).speed, { timeout: 15000 }).toBeLessThan(-.2);
  await expect(page.locator('#coachText')).toContainText('ruller');
  expect(errors).toEqual([]);
});

test('brake, cameras, guide lines, again and past the harbour', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await open(page, { difficulty: 'hard' });
  const brake = page.locator('[data-gear=brake]'), view = page.locator('[data-do=view] span');
  await expect(brake).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Space');
  await expect(brake).toHaveAttribute('aria-pressed', 'false');
  for (const name of ['Oppefra', 'Bakkamera', 'Fra broen', 'Følg bilen', 'Oppefra', 'Bakkamera']) { await page.keyboard.press('KeyC'); await expect(view).toHaveText(name); }
  // The reversing camera draws where the trailer goes, its angle, and the depth.
  const guide = page.locator('#launchGuide');
  await expect(guide).toBeVisible(); await expect(guide).toContainText('Vinkel'); await expect(guide).toContainText('På land');
  await expect(guide.locator('.far')).toHaveAttribute('d', /^M[\d.-]+ [\d.-]+L/);
  await more(page, 'lines'); await expect(guide).toBeHidden(); await more(page, 'lines'); await expect(guide).toBeVisible();
  // On Hard the wheel is the player's own, also in reverse.
  await page.keyboard.down('ArrowDown'); await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await tow(page)).steer, { timeout: 15000 }).toBeGreaterThan(.4);
  await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowDown');
  await more(page, 'again');
  await expect.poll(async () => Math.abs((await tow(page)).steer)).toBeLessThan(.02);
  await more(page, 'skip');
  await expect(page.locator('#launchPanel')).toBeHidden(); await expect(guide).toBeHidden();
  expect(await tow(page)).toBeFalsy();
  expect(await page.evaluate(() => SailingWorld.heightAt(SAILING_GAME.state.x, SAILING_GAME.state.y))).toBeLessThan(-1);
  // The next start is on land again.
  await page.evaluate(() => document.querySelector('#restartButton').click());
  await expect(page.locator('#launchPanel')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the car is heard at its own revs, the exhaust gulps under water, and tyres hiss where it is wet', async ({ page }) => {
  await page.goto('http://127.0.0.1:' + PORT); await page.waitForFunction(() => window.TackPickupAudio);
  const heard = await page.evaluate(async () => {
    // With the recordings in: they are what the player hears.
    await TackSoundBank.loadAll(new OfflineAudioContext(1, 1, 22050), ['pickup-760', 'pickup-1250', 'pickup-1750', 'pickup-2600']);
    const S = SailingSlipway, listen = async (u, more, volume = .5) => {
      const rate = 22050, ctx = new OfflineAudioContext(1, rate * 3, rate), voice = TackPickupAudio.create(ctx, ctx.destination), w = S.world(u, 0), z = S.height(w.x, w.y);
      const car = { x: w.x, y: w.y, heave: z > -Infinity ? z : S.top, theta: S.heading + Math.PI, pitch: u > 0 ? .13 : 0, speed: 0, side: 0, rpm: 760, load: 0, slip: [0, 0, 0, 0], ...more };
      voice.update(car, volume); for (let t = .1; t < 3; t += .1) ctx.suspend(t).then(() => { voice.update(car, volume); ctx.resume(); });
      const d = (await ctx.startRendering()).getChannelData(0).slice(rate);
      const power = f => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const q = 2 * Math.PI * f * i / rate; a += d[i] * Math.cos(q); b += d[i] * Math.sin(q); } return Math.hypot(a, b) / d.length; };
      const fire = car.rpm / 30; let best = 0, at = 0; for (let f = fire * .8; f < fire * 1.25; f += .25) { const p = power(f) + power(2 * f); if (p > best) { best = p; at = f; } }
      let high = 0, last = 0; for (const v of d) { const e = v - last; last = v; high += e * e; }
      return { pitch: at / fire, rms: Math.sqrt(d.reduce((n, v) => n + v * v, 0) / d.length), high: Math.sqrt(high / d.length), peak: d.reduce((n, v) => Math.max(n, Math.abs(v)), 0), ...TackPickupAudio.heed(car) };
    };
    return { idle: await listen(-10), pull: await listen(-10, { rpm: 2600, load: 1 }), under: await listen(17), stalled: await listen(17, { stalled: true, rpm: 0 }), dry: await listen(-10, { speed: 3, stalled: true, rpm: 0 }), ramp: await listen(11, { speed: 3, stalled: true, rpm: 0 }), off: await listen(-10, {}, 0) };
  });
  expect(heard.idle.pitch).toBeCloseTo(1, 1); expect(heard.pull.pitch).toBeCloseTo(1, 1); expect(heard.pull.rms).toBeGreaterThan(heard.idle.rms * 1.3); expect(heard.pull.peak).toBeLessThan(.9);
  expect(heard.idle.pipe).toBe(0); expect(heard.under.pipe).toBe(1); expect(heard.under.rms).toBeGreaterThan(.03); expect(heard.stalled.rms).toBeLessThan(.002);
  expect(heard.dry.wet).toBe(0); expect(heard.ramp.wet).toBeGreaterThan(.2); expect(heard.ramp.high).toBeGreaterThan(heard.dry.high * 1.5); expect(heard.off.rms).toBe(0);
});

test('back to the start and past the harbour work whatever has happened', async ({ page }) => {
  test.setTimeout(200000);
  const errors = await open(page), at = async (u, set) => { await onRamp(page, u, set); if (set?.off) await letGo(page); };
  for (const [name, u, set] of [['on the ramp', 5], ['loose', 19, { off: true }], ['trailer let go', 5, { hitched: false }], ['aboard', 19, { off: true, aboard: true }], ['under way', 19, { off: true, aboard: true, started: true }]]) {
    await at(u, set); await page.waitForTimeout(250);
    await page.evaluate(() => document.querySelector('#restartButton').click());
    await expect.poll(async () => { const t = await tow(page); return t && t.lashed && t.strap && t.park && t.hitched && !t.aboard; }, { message: 'Sæt tilbage: ' + name }).toBe(true);
    await at(u, set); await page.waitForTimeout(250);
    await more(page, 'skip'); await expect(page.locator('#launchPanel')).toBeHidden(); expect(await tow(page), 'Direkte i vandet: ' + name).toBeFalsy();
    await page.evaluate(() => document.querySelector('#restartButton').click()); await expect(page.locator('#launchPanel')).toBeVisible();
  }
  // An engine full of water: E pulls the car up again.
  await onRamp(page, 24); await page.evaluate(() => { SAILING_GAME.state.tow.car.stalled = true; SAILING_GAME.state.tow.car.flood = .8; }); await expect(page.locator('.launch-act')).toHaveText(/Træk bilen op/);
  await page.keyboard.press('KeyE'); await expect.poll(() => page.evaluate(() => !!SAILING_GAME.state.tow.rescue)).toBe(true); await expect.poll(() => page.evaluate(() => SAILING_GAME.state.tow.car.stalled), { timeout: 60000 }).toBe(false);
  expect(errors).toEqual([]);
});

test('a boat already afloat goes back on land by a dial of its own', async ({ page }) => {
  const errors = await open(page, { land: false });
  await expect(page.locator('#launchPanel')).toBeHidden();
  const land = page.locator('#gearDials [data-dial=land]');
  await land.click();
  await expect(page.locator('#launchPanel')).toBeVisible();
  expect((await tow(page)).lashed).toBe(true);
  // Again starts on land again, and past the harbour ends it.
  await page.evaluate(() => document.querySelector('#restartButton').click());
  await expect(page.locator('#launchPanel')).toBeVisible();
  // It was asked for this boat only: the next one begins where the start page says.
  const change = boat => page.evaluate(b => document.querySelector(`[data-boat="${b}"]`).click(), boat);
  await change('jetski'); await page.waitForFunction(() => SAILING_GAME.state.boatId === 'jetski');
  await expect(page.locator('#launchPanel')).toBeHidden();
  await change('rib'); await page.waitForFunction(() => SAILING_GAME.state.boatId === 'rib');
  await page.keyboard.press('KeyH'); await land.click();
  await more(page, 'skip');
  await expect(page.locator('#launchPanel')).toBeHidden();
  // The choice on the start page is the player's own, so the next start is afloat.
  await expect(page.locator('#introLaunch')).toHaveValue('water');
  await page.evaluate(() => document.querySelector('#restartButton').click());
  await expect.poll(() => page.evaluate(() => SAILING_GAME.state.time)).toBeGreaterThan(.2);
  expect(await tow(page)).toBeFalsy();
  // A boat without a trailer has no such button.
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="yacht"]').click(); });
  await page.evaluate(() => document.querySelector('#restartButton').click());
  await page.keyboard.press('Escape'); await page.keyboard.press('KeyH');
  await expect(page.locator('.key-line')).toContainText('Havn 1/');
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
    // The quick way by thumb.
    test.setTimeout(120000);
    const middle = async q => { const b = await page.locator(q).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, finger = await page.context().newCDPSession(page);
    const down = at => finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }), up = () => finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await onRamp(page, 17); await page.locator('[data-gear=brake]').tap(); await expect.poll(async () => (await tow(page)).park).toBe(false);
    await down(await middle('.launch-drive [data-hold=ArrowDown]')); await expect(page.locator('.launch-depth')).toHaveClass(/deep/, { timeout: 40000 }); await up();
    await page.locator('[data-gear=brake]').tap(); await down(await middle('[data-gear=out]')); await expect.poll(async () => (await tow(page)).strap, { timeout: 40000 }).toBe(false); await up();
    await page.locator('.launch-swap').tap(); await expect.poll(async () => (await tow(page)).aboard, { timeout: 20000 }).toBe(true);
    // The slip aboard is inside the screen, and its buttons work by thumb.
    const slip = await page.locator('#launchPanel').boundingBox(); expect(slip.x).toBeGreaterThanOrEqual(0); expect(slip.x + slip.width).toBeLessThanOrEqual(390);
    await page.locator('.launch-act').tap(); await expect.poll(async () => (await tow(page)).aboard, { timeout: 20000 }).toBe(false);
    // The winch runs while the thumb is on it.
    // Back on land the loading screen covers her for a moment, and a thumb would land on that.
    await onRamp(page, 19, { lashed: false }); await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))); await page.waitForFunction(() => !TackLoader.busy);
    await down(await middle('[data-gear=out]')); await expect.poll(async () => (await tow(page)).way).toBe(-1); await up(); await expect.poll(async () => (await tow(page)).way).toBe(0);
    expect(errors).toEqual([]);
  });
  for (const [width, height] of [[390, 844], [844, 390]]) test(`up in the town a thumb lets the hand brake go and drives, ${width} wide`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors = await open(page, { land: 'town' });
    await expect(page.locator('#launchPanel')).toHaveClass(/driving/);
    const whole = await page.locator('#launchPanel').boundingBox(), parts = await page.locator('#launchPanel :is(button, .launch-plan, .launch-now, .launch-dash):visible').all(), boxes = await Promise.all(parts.map(q => q.boundingBox()));
    expect(whole.x).toBeGreaterThanOrEqual(0); expect(whole.x + whole.width).toBeLessThanOrEqual(width); expect(whole.y + whole.height).toBeLessThanOrEqual(height);
    // Nothing lies over anything else, and nothing hangs outside the panel.
    boxes.forEach((a, i) => {
      expect(a.x + a.width).toBeLessThanOrEqual(whole.x + whole.width + .5);
      for (const b of boxes.slice(i + 1)) expect(Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1).toBe(false);
    });
    await page.locator('[data-do=brake]').tap(); await expect.poll(async () => (await tow(page)).park).toBe(false);
    const gas = await page.locator('.launch-drive [data-hold=ArrowUp]').boundingBox(), finger = await page.context().newCDPSession(page);
    await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: gas.x + gas.width / 2, y: gas.y + gas.height / 2 }] });
    await expect.poll(async () => (await tow(page)).speed, { timeout: 20000 }).toBeGreaterThan(1);
    await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    expect(errors).toEqual([]);
  });
});

// Car and helm can be changed wherever she is near enough, by key and by button.
for (const boat of ['rib', 'jetski']) test(`between the car and the helm: in the streets, at the ramp and afloat, ${boat}`, async ({ page }) => {
  test.setTimeout(300000);
  const errors = await open(page, { boat, land: 'town' });
  const panel = page.locator('#launchPanel'), button = name => panel.locator('button:visible').filter({ hasText: name }).first();
  // The walk between car and helm runs on the game's clock, which a loaded machine slows.
  const aboard = want => expect.poll(async () => (await tow(page)).aboard, { timeout: 20000 }).toBe(want);
  // There and back by key, then by button, from wherever he is: after she floats
  // off, where she drifts decides whether he is still at the helm.
  const both = async () => {
    const was = (await tow(page)).aboard, go = on => button(on ? /Til båden|Gå om bord/ : /Til bilen|Gå til bilen/).click();
    await page.keyboard.press('KeyB'); await aboard(!was); await page.keyboard.press('KeyB'); await aboard(was);
    await go(!was); await aboard(!was); await go(was); await aboard(was);
  };
  // Driving in the streets, where the dials are put away.
  await page.keyboard.press('Space'); await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowUp');
  await expect(panel).toHaveClass(/driving/); await both();
  await expect(panel).toHaveClass(/driving/);
  // By the ramp on land, and backed into the water with her still on the trailer.
  await onRamp(page, -13.5); await expect(panel).not.toHaveClass(/driving/); await both();
  await onRamp(page, 20); await page.waitForTimeout(1500); await both();
  // Let go from the helm, and straight back to the car while she slides.
  await page.keyboard.press('KeyB'); await aboard(true); await page.keyboard.press('KeyE');
  await expect.poll(async () => (await tow(page)).lashed, { timeout: 20000 }).toBe(false);
  await page.keyboard.press('KeyB'); await aboard(false); await page.keyboard.press('KeyB'); await aboard(true);
  await expect.poll(async () => (await tow(page)).off, { timeout: 90000 }).toBe(true);
  await both();
  // Out from the harbour, as far as a walk reaches. He may be at the helm already.
  if (!(await tow(page)).aboard) await page.keyboard.press('KeyB');
  await aboard(true);
  const move = u => page.evaluate(u => { const s = SAILING_GAME.state, p = SailingSlipway.world(u, 0); Object.assign(s, { x: p.x, y: p.y, vx: 0, vy: 0, omega: 0 }); }, u);
  await move(110); await page.keyboard.press('KeyB'); await aboard(false); await page.keyboard.press('KeyB'); await aboard(true);
  await button(/Til bilen/).click(); await aboard(false); await button(/Til båden|Gå om bord/).click(); await aboard(true);
  // Further than that there is nothing to press.
  await move(250); await expect(panel).toBeHidden(); await page.keyboard.press('KeyB'); await page.waitForTimeout(600); await aboard(true);
  expect(errors).toEqual([]);
});

test('aboard on the trailer: Slip båden refuses on land, lets her go on the wet ramp, and B goes back', async ({ page }) => {
  test.setTimeout(240000);
  const errors = await open(page);
  const act = page.locator('.launch-act'), tip = page.locator('.launch-tip'), toast = page.locator('#toast');
  await page.keyboard.press('KeyB'); await expect.poll(async () => (await tow(page)).aboard).toBe(true);
  await expect(page.locator('#craftLever')).toBeVisible(); await expect(act).toHaveText(/Slip båden/);
  await expect(tip).toHaveText(/B går til bilen/);
  // On dry land nothing lets go, and she stays where she is.
  await page.keyboard.press('KeyE'); await expect(toast).toHaveText(/bak længere ned i vandet/);
  expect(await tow(page)).toMatchObject({ lashed: true, strap: true, off: false });
  // Back to the car, down the ramp, and aboard again.
  await page.keyboard.press('KeyB'); await expect.poll(async () => (await tow(page)).aboard).toBe(false);
  await onRamp(page, 17); await page.keyboard.press('Space'); await page.keyboard.down('ArrowDown');
  await expect(page.locator('.launch-depth')).toHaveClass(/deep/, { timeout: 40000 }); await page.keyboard.up('ArrowDown'); await page.keyboard.press('Space');
  await page.keyboard.press('KeyB'); await expect.poll(async () => (await tow(page)).aboard).toBe(true);
  await expect(tip).toHaveText(/E slipper båden/, { timeout: 20000 });
  await act.click();
  await expect.poll(async () => { const t = await tow(page); return t.lashed || t.strap; }, { timeout: 20000 }).toBe(false);
  await expect.poll(async () => (await tow(page)).off, { timeout: 90000 }).toBe(true);
  expect((await tow(page)).aboard).toBe(true);
  await page.keyboard.press('KeyB'); await expect.poll(async () => (await tow(page)).aboard).toBe(false);
  await expect(page.locator('.launch-swap')).toHaveText(/Til båden/);
  expect(errors).toEqual([]);
});
