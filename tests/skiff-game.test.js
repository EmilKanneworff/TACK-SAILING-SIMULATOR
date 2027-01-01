'use strict';
// Skiff 49 in the game itself: the picker, her dials, the help with the balance,
// the gennaker on its sprit, a capsize, the cameras and what the coach says.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { openSails, sailDial } = require('../scripts/browser-setup.cjs');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(35100 + Number(process.env.TEST_PARALLEL_INDEX || 0)), wait = { timeout: 40000 };
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function aboard(page, { level = 'hard', knots = 9, twa = 60, trim = .5 } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  await page.addInitScript(level => localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ personal: { difficulty: level, quality: 'low' } })), level);
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME, null, { timeout: 60000 });
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="skiff"]').click(); });
  await page.click('#startButton');
  await place(page, { knots, twa, trim });
  return errors;
}
// Open water, a steady wind, and the sheet where the test wants it.
const place = (page, { knots = 9, twa = 60, trim = .5, way = 3 } = {}) => page.evaluate(({ knots, twa, trim, way }) => {
  const { state, env } = SAILING_GAME, P = SailPhysics, theta = (90 + twa) * P.DEG;
  Object.assign(env, { speed: knots * .514444, windReferenceHeight: 2, direction: 0, gusts: 0, waveHeight: .1, chop: .1, shelter: false });
  Object.assign(state, P.createState({ boatId: 'skiff', x: 0, y: -13000, time: state.time, theta, vx: way * Math.cos(theta), vy: way * Math.sin(theta), sheet: P.sheetFromTrim(trim, 'skiff') }, env));
  const sheet = document.getElementById('sheetControl'); sheet.value = trim * 100; sheet.dispatchEvent(new Event('input', { bubbles: true }));
}, { knots, twa, trim, way });
const dial = (page, id) => page.locator(`#gearDials [data-dial=${id}]`);

test('the picker shows Skiff 49, and she has her own dials and places', async ({ page }) => {
  const errors = await aboard(page);
  await page.keyboard.press('KeyB');
  const card = page.locator('[data-boat="skiff"]');
  await expect(card).toContainText('Skiff 49'); await expect(card).toHaveAttribute('aria-pressed', 'true');
  // The card's picture: loaded, in the card's 1.6 : 1, and sharp enough. The
  // renders are redone now and then (806 wide since 31 Dec), so not one width.
  const [width, height] = await card.locator('img').evaluate(img => img.decode().then(() => [img.naturalWidth, img.naturalHeight]));
  expect(width).toBeGreaterThanOrEqual(800);
  expect(width / height).toBeCloseTo(1.6, 1);
  await page.click('[data-close="boatPicker"]');
  // F opens the sails as on every boat, and the help with the balance is beside it.
  await expect(page.locator('#gearDials .dial-name')).toHaveText(['Vægt', 'Sejl', 'Balance', 'Trim', 'Sværd', 'Anker', 'Havn', 'Detaljer']);
  await dial(page, 'crew').click();
  for (const name of ['Inde', 'En ude', 'Trapez']) await expect(page.locator('#gearFold, .part-card').getByRole('button', { name: new RegExp('^' + name) }).first()).toBeVisible();
  // The main's card offers no reef either.
  expect(await page.evaluate(() => SailingBoats.get('skiff').oneRig)).toBe(true);
  expect(errors).toEqual([]);
});

test('on Svær the help with the balance starts off and goes on and off, and stays on at Let', async ({ page }) => {
  const errors = await aboard(page), help = () => page.evaluate(() => SailingGear.read(SAILING_GAME.state, SAILING_GAME.env).balance);
  await expect(dial(page, 'balance')).toHaveAttribute('aria-pressed', 'false'); await expect(dial(page, 'balance').locator('.dial-figure')).toHaveText('Fra');
  await page.keyboard.press('KeyN');
  await expect(dial(page, 'balance')).toHaveAttribute('aria-pressed', 'true'); await expect(dial(page, 'balance').locator('.dial-figure')).toHaveText('Til');
  await expect.poll(help, wait).toBe(true);
  await dial(page, 'balance').click();
  await expect(dial(page, 'balance').locator('.dial-figure')).toHaveText('Fra'); await expect.poll(help, wait).toBe(false);
  await page.evaluate(() => { SAILING_GAME.env.difficulty = 'easy'; });
  await page.keyboard.press('KeyN');
  await expect(page.locator('#toast')).toContainText('På Let er hjælpen altid til');
  expect(await page.evaluate(() => TackGear.command.balance)).toBeUndefined();
  expect(errors).toEqual([]);
});

test('two people sail her from the wire, and all five cameras follow', async ({ page }) => {
  const errors = await aboard(page, { level: 'easy', knots: 13, twa: 50, trim: .7 });
  await page.waitForFunction(() => SAILING_GAME.state.crewPoseBlend > 2.7, null, wait);
  const seen = await page.evaluate(() => {
    const w = SAILING_GAME.scene, T = THREE, wires = [], people = w.racingCrew.length;
    w.hull.updateWorldMatrix(true, true);
    const heads = [w.person, ...w.racingCrew.slice(0).map(c => c.person || c)].map(p => w.hull.worldToLocal(p.head.getWorldPosition(new T.Vector3())));
    return { people, heads: heads.map(h => [h.x, h.y, h.z]), beam: w.model.beam };
  });
  expect(seen.people).toBeGreaterThanOrEqual(1);
  for (const [, , z] of seen.heads) expect(Math.abs(z)).toBeGreaterThan(seen.beam / 2 + .9);
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(500);
    const view = await page.evaluate(() => { const { camera, hull } = SAILING_GAME.scene, p = hull.getWorldPosition(new THREE.Vector3()); return { away: camera.position.distanceTo(p), high: camera.position.y, fine: camera.position.toArray().every(Number.isFinite) }; });
    expect(view.fine).toBe(true); expect(view.away, 'camera ' + i).toBeLessThan(45); expect(view.high).toBeGreaterThan(0);
    await page.keyboard.press('KeyC');
  }
  expect(errors).toEqual([]);
});

test('the gennaker goes up on its sprit and comes down again', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page, { level: 'easy', knots: 9, twa: 135, trim: .3 });
  const press = () => sailDial(page, 'gennaker').click();
  // One main without reefs, a jib and a gennaker. Each has its dial in the menu.
  await openSails(page);
  await expect(page.locator('#gearDials [data-dial^=sail-] .dial-name')).toHaveText(['Storsejl', 'Fok', 'Gennaker', 'Skøde']);
  await expect(sailDial(page, 'main')).toHaveAccessibleName(/^Storsejl: Oppe, \d+ m²$/);
  await page.keyboard.press('Digit2');
  await expect(sailDial(page, 'main')).toHaveAccessibleName(/^Storsejl: Oppe, \d+ m²$/);
  await press();
  await page.waitForFunction(() => SAILING_GAME.state.spinnaker?.hoist > .95 && SAILING_GAME.state.spinnaker.fill > .8, null, wait);
  const up = await page.evaluate(() => { const w = SAILING_GAME.scene, box = new THREE.Box3().setFromObject(w.gennakerMesh); return { visible: w.gennakerMesh.visible, high: box.max.y - box.min.y, knots: Math.hypot(SAILING_GAME.state.vx, SAILING_GAME.state.vy) * 1.944 }; });
  expect(up.visible).toBe(true); expect(up.high).toBeGreaterThan(5);
  await press();
  await page.waitForFunction(() => SAILING_GAME.state.spinnaker?.phase === 'down', null, wait);
  expect(await page.evaluate(() => SAILING_GAME.scene.gennakerMesh.visible)).toBe(false);
  expect(errors).toEqual([]);
});

test('she goes over, and the two bring her up again', async ({ page }) => {
  test.setTimeout(120000);
  const errors = await aboard(page, { knots: 8 });
  await page.evaluate(() => { SAILING_GAME.state.heel = 1.6; });
  await page.waitForFunction(() => SAILING_GAME.state.capsized, null, wait);
  const from = await page.evaluate(() => SAILING_GAME.state.time);
  await page.waitForFunction(() => !SAILING_GAME.state.capsized && !SAILING_GAME.state.recovering, null, wait);
  expect(await page.evaluate(from => SAILING_GAME.state.time - from, from)).toBeLessThan(9);
  expect(errors).toEqual([]);
});

test('the coach says what saves her', async ({ page }) => {
  const errors = await aboard(page);
  const said = await page.evaluate(() => {
    const base = { heel: 0, pitch: 0, vx: 5, vy: 0, crewCG: { z: 1.5 }, gear: null }, D = Math.PI / 180, ask = (more, env = 'hard', pose = 3) => TackSkiff.advice({ ...base, ...more }, { difficulty: env }, { windward: 1, pose })?.[0] ?? null;
    return [ask({}), ask({ pitch: -8 * D }), ask({ heel: -20 * D }), ask({ heel: -20 * D, spinnaker: { fill: 1 } }), ask({ heel: -10 * D }, 'hard', 2), ask({ heel: 10 * D }), ask({ vx: .3 })];
  });
  expect(said).toEqual([null, 'Stævnen graver sig ned', 'Båden krænger', 'Gennakeren vælter jer', 'Mere modvægt', 'Båden vælter ind over jer', null]);
  expect(errors).toEqual([]);
});

test('another player sees the same two people, on the wire and on the board', async ({ page }) => {
  const errors = await aboard(page, { knots: 12, twa: 50, trim: .7 });
  // Over the network a boat comes without the joints of her crew.
  const seen = await page.evaluate(() => {
    const G = SAILING_GAME, w = G.scene, P = SailPhysics, out = []; window.requestAnimationFrame = () => 0; w.render = () => {};
    let clock = 0; const s = G.state, step = seconds => { for (let i = 0; i < Math.round(seconds * 60); i++) { TackSimulation.stepBoat(s, { steer: Math.max(-1, Math.min(1, -3.2 * P.wrap(140 * P.DEG - s.theta) + 1.3 * s.omega)), trim: 0, crewPose: 3, crew: 1, difficulty: 'hard' }, G.env, 1 / 60); SailingRecovery.update(s, G.env, clock += 1000 / 60); } };
    const heads = state => { w.update(state, G.env, { marks: [] }, 1 / 30, { quality: 'low', cameraMode: 0 }); w.hull.updateWorldMatrix(true, true); return [w.person, w.racingCrew[0].person].map(p => w.hull.worldToLocal(p.head.getWorldPosition(new THREE.Vector3())).toArray()); };
    const look = what => out.push({ what, own: heads(s), seen: heads({ ...s, crewJoints: undefined }), lines: w.trapezeLines.map(l => l.visible), righting: w.rightingLines.map(l => l.visible), stage: s.crewRight });
    step(10); look('wire');
    s.heel = -1.5; for (let i = 0; i < 8 * 60 && !(s.capsized && s.crewRight > 2.2); i++) step(1 / 60); look('board');
    return out;
  });
  for (const v of seen) v.own.forEach((head, i) => head.forEach((q, k) => expect(v.seen[i][k], v.what).toBeCloseTo(q, 1)));
  expect(seen[0].lines).toEqual([true, true]); expect(seen[0].righting).toEqual([false, false]);
  expect(seen[1].lines).toEqual([false, false]); expect(seen[1].righting, String(seen[1].stage)).toEqual([true, true]);
  expect(errors).toEqual([]);
});

test('she sounds like a skiff: a hiss when she planes, a crack when the gennaker fills, silent when off', async ({ page }) => {
  await aboard(page);
  const heard = await page.evaluate(async () => {
    const listen = async (V, volume, more = () => ({})) => {
      const rate = 22050, ctx = new OfflineAudioContext(1, rate * 3, rate), buffer = ctx.createBuffer(1, rate, rate), d = buffer.getChannelData(0);
      let seed = 7; for (let i = 0; i < rate; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; d[i] = ((seed >>> 0) / 4294967295 * 2 - 1) * .62; }
      const noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true; noise.start();
      const voice = TackSkiffAudio.create(ctx, ctx.destination, noise);
      const state = t => ({ boatId: 'skiff', time: t, vx: V, vy: 0, wind: { aws: 8 }, ...more(t) });
      for (let t = .02; t < 3; t += .04) ctx.suspend(t).then(() => { voice.update(state(t), volume); ctx.resume(); });
      const out = (await ctx.startRendering()).getChannelData(0), loud = (a, b) => { const x = out.slice(rate * a, rate * b); return Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length); };
      return { all: loud(1, 3), before: loud(1.5, 1.95), after: loud(2, 2.15) };
    };
    const sail = t => ({ spinnaker: { hoist: 1, flutter: t < 2 ? .8 : 0 } });
    return { slow: await listen(2, .7), planing: await listen(9, .7), over: await listen(9, .7, () => ({ capsized: true })), fills: await listen(1, .7, sail), off: await listen(9, 0) };
  });
  expect(heard.planing.all).toBeGreaterThan(heard.slow.all * 2.5); expect(heard.planing.all).toBeLessThan(.4);
  expect(heard.over.all).toBeLessThan(heard.planing.all * .05);
  expect(heard.fills.after).toBeGreaterThan(heard.fills.before * 3);
  expect(heard.off.all).toBe(0);
});
