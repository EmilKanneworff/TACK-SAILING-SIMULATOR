// The damage in the game itself: a blow gives its stage, R puts her back, the
// switch turns it off, and boats not yet included are left alone.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 760, height: 480 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34760 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function aboard(page, boat, damage = 'on') {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(d => {
    localStorage.setItem('tack.damage', d);
    localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: { speed: .5, direction: 250, gusts: 0, waveHeight: 0, chop: 0 }, personal: { quality: 'low', difficulty: 'easy', volume: 0 } }));
  }, damage);
  await page.goto('http://127.0.0.1:' + PORT + '/');
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(id => document.querySelector('#boatPicker [data-boat="' + id + '"]').click(), boat);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .3);
  return errors;
}
function drive(page, boat, speed) {
  const { createSimulation } = require('../assets/simulation/node'), { drawnWorld } = require('./fixtures/drawn-world'), { bumper } = require('./fixtures/bump');
  const sim = createSimulation(), spot = bumper(sim, drawnWorld(sim)).find(boat, 'quay', 'ahead', .5, 8);
  return page.evaluate(p => Object.assign(SAILING_GAME.state, p), { x: spot.x - Math.cos(spot.course) * 5, y: spot.y - Math.sin(spot.course) * 5, theta: spot.theta, vx: speed * Math.cos(spot.course), vy: speed * Math.sin(spot.course), omega: 0 });
}
const run = page => page.evaluate(() => { const r = TackDamageView.run; return r && { stage: r.d.stage, fire: r.d.fire, parts: r.parts.length }; });

test('a violent blow burns, breaks pieces off, and R puts her back', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page, 'speedboat');
  await drive(page, 'speedboat', 24);
  await page.waitForFunction(() => TackDamageView.run?.d.stage === 3, null, { timeout: 60000 });
  const hurt = await run(page);
  expect(hurt.fire).toBe(true);
  expect(hurt.parts).toBeGreaterThan(5);
  expect(hurt.parts).toBeLessThanOrEqual(40);
  await page.keyboard.press('r');
  await page.waitForFunction(() => !TackDamageView.run?.d.stage);
  expect(await page.evaluate(() => SAILING_GAME.scene.sailor?.visible ?? true)).toBe(true);
  expect(errors).toEqual([]);
});

test('with damage off nothing is damaged', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page, 'speedboat', 'off');
  await drive(page, 'speedboat', 24);
  await page.waitForFunction(() => SAILING_GAME.state.touch?.n > 0, null, { timeout: 60000 });
  await page.waitForTimeout(500);
  expect(await run(page)).toBeNull();
  expect(errors).toEqual([]);
});

// Every craft in the list, new ones too, through all three stages. Numbers must
// stay numbers, and afterwards all she was given and all that was hidden or bent
// must be as before.
test('every craft takes all three stages, stays finite and is put back', async ({ page }) => {
  test.setTimeout(600000);
  const { ids } = require('./boats.cjs');
  const errors = await aboard(page, 'speedboat');
  const look = () => page.evaluate(() => {
    const w = SAILING_GAME.scene, air = TackAirMode.active, root = air ? TackAirMode.mode.model.group : w.boatRoot;
    let shown = 0, shapes = 0, bad = 0; root.updateMatrixWorld(true);
    root.traverse(o => { if (o.isMesh) { shapes++; let v = o.visible; o.traverseAncestors(p => { v &&= p.visible; }); if (v) shown++; } if (!o.matrixWorld.elements.every(Number.isFinite)) bad++; });
    const r = TackDamageView.run;
    for (const p of r?.parts || []) if (![p.x, p.y, p.z, p.vx, p.vy, p.vz, p.rx].every(Number.isFinite)) bad++;
    for (const p of r?.puffs || []) if (![p.x, p.y, p.z].every(Number.isFinite)) bad++;
    if (!w.camera.position.toArray().every(Number.isFinite)) bad++;
    return { shown, shapes, bad, stage: r?.d.stage || 0, cls: r?.d.cls, parts: r?.parts.length || 0, fire: r?.d.fire };
  });
  for (const id of ids) for (const stage of [1, 2, 3]) {
    await page.evaluate(id => document.querySelector('#boatPicker [data-boat="' + id + '"]').click(), id);
    await page.waitForFunction(id => SAILING_GAME.state.boatId === id && TackDamageView.run?.card.id === id, id);
    await page.waitForTimeout(100);
    expect(await page.evaluate(stage => TackDamageView.force(stage), stage), `${id} ${stage}`).toBe(true);
    await page.waitForTimeout(700);
    const hurt = await look();
    expect(hurt.bad, `${id} ${stage}: not a number`).toBe(0);
    expect(hurt.stage).toBe(stage);
    expect(hurt.parts).toBeLessThanOrEqual(40);
    if (stage < 3) expect(hurt.fire, id).toBe(false);
    await page.keyboard.press('r');
    await page.waitForFunction(() => !TackDamageView.run?.d.stage);
    await page.waitForTimeout(100);
    const whole = await page.evaluate(() => { const w = SAILING_GAME.scene; let extra = 0; w.hull.traverse(o => { if (o.geometry?.userData.own) extra++; }); return { extra, boomDown: Math.abs(w.boomPivot?.rotation.z || 0) > .05 }; });
    expect(whole, `${id} ${stage}: left behind`).toEqual({ extra: 0, boomDown: false });
  }
  for (const air of ['libel', 'terne']) for (const how of [{ z: 9, vz: -15, v: 17 }, { z: 1.5, vz: -5, v: 6 }, { z: 1.2, vz: -2, v: 1 }]) {
    await page.evaluate(id => TackAirMode.enter(id, { get state() { return SAILING_GAME.state; }, env: () => SAILING_GAME.env, bottom: () => {} }), air);
    await page.waitForTimeout(600);
    await page.evaluate(h => { const s = TackAirMode.mode.s, a = TackAir.angles(s.q).theta; Object.assign(s, { z: s.z + h.z, vx: h.v * Math.cos(a), vy: h.v * Math.sin(a), vz: h.vz, engineOn: false, collective: 0, throttle: 0, onGround: false, flown: true }); }, how);
    await page.waitForTimeout(2500);
    const got = await look();
    expect(got.bad, `${air}: not a number`).toBe(0);
    await page.evaluate(() => TackAirMode.exit());
  }
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => { let left = 0; SAILING_GAME.scene.scene.traverse(o => { if (o.geometry?.userData.own) left++; }); return left; })).toBe(0);
  expect(errors).toEqual([]);
});

test('those who jump clear push off from bent knees, and their legs move in the water', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page, 'rib');
  expect(await page.evaluate(() => TackDamageView.force(3))).toBe(true);
  const knee = () => page.evaluate(() => { const l = TackDamageView.run?.people?.[0]?.m.userData.leg1; return l ? [l.hip.rotation.z, l.knee.rotation.z] : null; });
  await page.waitForFunction(() => TackDamageView.run?.people?.[0]?.t > .02);
  const off = await knee();
  expect(off, 'the legs have a hip and a knee').not.toBeNull();
  expect(-off[1], 'the knee is bent at the push-off').toBeGreaterThan(.6);
  await page.waitForFunction(() => TackDamageView.run?.people?.[0]?.t > 2);
  const a = await knee();await page.waitForTimeout(400);const b = await knee();
  expect(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]), 'treading water').toBeGreaterThan(.05);
  expect(errors).toEqual([]);
});

test('R is the anchor on a whole boat and starts again only on a damaged one', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page, 'speedboat');
  const said = () => page.evaluate(() => document.getElementById('toast').textContent);
  await page.evaluate(() => { window.restarts = 0; document.getElementById('restartButton').addEventListener('click', () => restarts++); });
  // Whole: R is the anchor's, as ever (here it answers for itself), and nothing starts again.
  await page.keyboard.press('r');
  await page.waitForFunction(() => /ank(er|re)/i.test(document.getElementById('toast').textContent));
  expect(await page.evaluate(() => restarts)).toBe(0);
  // Damaged: R starts again, and the anchor key never reaches the gear.
  expect(await page.evaluate(() => TackDamageView.force(2))).toBe(true);
  await page.keyboard.press('r');
  await page.waitForFunction(() => !TackDamageView.run?.d.stage);
  expect(await page.evaluate(() => restarts)).toBe(1);
  await page.waitForTimeout(300);
  expect(await said()).not.toMatch(/ank(er|re)/i);
  expect(errors).toEqual([]);
});

test('the helicopter: a fall tears her apart and R starts again', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page, 'speedboat');
  await page.evaluate(() => TackAirMode.enter('libel', { get state() { return SAILING_GAME.state; }, env: () => SAILING_GAME.env, bottom: () => {} }));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const s = TackAirMode.mode.s; Object.assign(s, { z: s.z + 9, vx: 17, vz: -15, engineOn: false, collective: 0, onGround: false }); });
  await page.waitForFunction(() => TackDamageView.run?.d.stage >= 2, null, { timeout: 60000 });
  expect((await run(page)).parts).toBeGreaterThan(3);
  await page.keyboard.press('r');
  await page.waitForFunction(() => !TackDamageView.run?.d.stage && !TackAirMode.state.crashed);
  expect(errors).toEqual([]);
});

// Nobody is left on or over the hull as she turns over: each one who jumps is
// clear of her within a third of a second (the tube went over through the
// second man, who seemed to stand on her bottom).
test('at a capsize nobody is left over the hull', async ({ page }) => {
  test.setTimeout(180000);
  const errors = await aboard(page, 'rib');
  for (const id of ['rib', 'gummi', 'jetski', 'minijet']) {
    await page.evaluate(id => document.querySelector('#boatPicker [data-boat="' + id + '"]').click(), id);
    await page.waitForFunction(id => SAILING_GAME.state.boatId === id && TackDamageView.run?.card.id === id, id);
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => TackDamageView.force(3))).toBe(true);
    const over = await page.evaluate(async () => {
      // Her own shape in her own frame with a metre round her sides and
      // bottom and over her deck: one standing on her bottom or side as she
      // turns, or still on her deck, has his middle within it. (Not up to
      // her arch: that is a frame, and its box sweeps far.)
      const w = SAILING_GAME.scene, T = w.T, at = new T.Vector3(), inv = new T.Matrix4();
      let worst = 0, seen = 0;
      for (let f = 0; f < 50; f++) {
        await new Promise(r => setTimeout(r, 40));
        w.hull.updateMatrixWorld(true); inv.copy(w.hull.matrixWorld).invert();
        const box = new T.Box3();
        w.hull.traverse(o => { if (!o.isMesh || !o.geometry) return; o.geometry.boundingBox || o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld))); });
        box.expandByVector(new T.Vector3(.2, 1, 1)); box.max.y = (TackDamageView.run.card.deckY || .5) + 1;
        for (const p of TackDamageView.run.people) {
          if (!p.m.visible || p.t < .3) continue;
          seen++; p.m.getWorldPosition(at); at.y += .9;
          if (box.containsPoint(w.hull.worldToLocal(at))) worst = Math.max(worst, p.t);
        }
      }
      return { worst: +worst.toFixed(2), seen, fate: TackDamageView.run.d.fate };
    });
    expect(over.seen, id).toBeGreaterThan(0);
    expect(over, id).toEqual({ worst: 0, seen: over.seen, fate: over.fate });
    await page.keyboard.press('r');
    await page.waitForFunction(() => !TackDamageView.run?.d.stage);
  }
  expect(errors).toEqual([]);
});
