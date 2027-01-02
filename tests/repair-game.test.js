// "Reparér båd?" in the game: run onto land or sunk, asked after a few seconds,
// and J or the button makes her whole in water that floats her. R starts over.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 960, height: 600 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34790 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function aboard(page, boat) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('tack.damage', 'on');
    localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: { speed: .5, direction: 250, gusts: 0, waveHeight: 0, chop: 0 }, personal: { quality: 'low', difficulty: 'easy', volume: 0 } }));
  });
  await page.goto('http://127.0.0.1:' + PORT + '/');
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(id => document.querySelector('#boatPicker [data-boat="' + id + '"]').click(), boat);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .3);
  return errors;
}
// Puts her on the first shore's land, or (`run`) sails her at it at full speed.
const toShore = (page, run = false) => page.evaluate(run => {
  const W = SailingWorld, depth = (x, y) => -W.heightAt(x, y), S = SAILING_GAME.state;
  for (const island of W.ISLANDS.filter(i => !i.outer)) for (let i = 1; i < island.points.length; i++) {
    const a = island.points[i - 1], b = island.points[i], len = Math.hypot(b.x - a.x, b.y - a.y); if (len < 6) continue;
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; let n = [(b.y - a.y) / len, (a.x - b.x) / len];
    if (W.heightAt(x + 8 * n[0], y + 8 * n[1]) > 0) n = [-n[0], -n[1]];
    if (!(depth(x + 40 * n[0], y + 40 * n[1]) > 4 && depth(x - 6 * n[0], y - 6 * n[1]) < -.4 && depth(x + 20 * n[0], y + 20 * n[1]) > 2.5)) continue;
    const theta = Math.atan2(-n[1], -n[0]), far = run ? 22 : -6, v = run ? 32 : 0;
    Object.assign(S, { x: x + far * n[0], y: y + far * n[1], theta, vx: v * Math.cos(theta), vy: v * Math.sin(theta), omega: 0 });
    return { x: S.x, y: S.y };
  }
}, run);
const asked = page => page.waitForFunction(() => TackRepairPrompt.shown, null, { timeout: 150000 });
const look = page => page.evaluate(() => {
  const s = SAILING_GAME.state, c = SailingBoats.get(s.boatId);
  return { x: s.x, y: s.y, theta: s.theta, speed: Math.hypot(s.vx, s.vy), depth: -SailingWorld.heightAt(s.x, s.y), need: TackDamage.hullDepth(c), stage: TackDamageView.run?.d.stage || 0,
    capsized: !!s.capsized, bilge: s.bilge || 0, heel: Math.abs(s.heel), crew: SAILING_GAME.scene.sailor?.visible ?? true, shown: TackRepairPrompt.shown, toast: document.getElementById('toast').textContent };
});
async function whole(page) {
  await page.waitForFunction(() => !TackRepairPrompt.shown && !TackDamageView.run?.d.stage);
  const now = await look(page);
  expect(now.speed).toBeLessThan(1);
  expect(now.depth).toBeGreaterThan(now.need);
  expect(now.capsized).toBe(false);
  expect(now.bilge).toBeLessThan(.05);
  expect(now.stage).toBe(0);
  // She floats: a few seconds on she has not met the bottom, and is not broken again.
  await page.waitForTimeout(2500);
  const later = await page.evaluate(() => ({ contact: !!SAILING_GAME.state.ground?.contact, stage: TackDamageView.run?.d.stage || 0 }));
  expect(later).toEqual({ contact: false, stage: 0 });
}
const shot = (page, name) => process.env.REPAIR_SHOTS ? page.screenshot({ path: process.env.REPAIR_SHOTS + '/' + name + '.png' }) : null;

for (const boat of ['laser', 'rib', 'yacht']) {
  test(boat + ': run onto land, asked after 5-6 s, J puts her back afloat', async ({ page }) => {
    test.setTimeout(480000);
    const errors = await aboard(page, boat);
    await shot(page, boat + '-0-foer');
    expect(await toShore(page)).toBeTruthy();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => -SailingWorld.heightAt(SAILING_GAME.state.x, SAILING_GAME.state.y))).toBeLessThan(0);
    await page.evaluate(() => TackDamageView.force(3));
    expect(await page.evaluate(() => TackDamageView.run.d.stage)).toBe(3);
    expect(await page.evaluate(() => TackRepairPrompt.shown)).toBeNull();
    await shot(page, boat + '-1-havari');
    await asked(page);
    const t = await page.evaluate(() => TackDamageView.run.d.t);
    expect(t).toBeGreaterThanOrEqual(5.5);
    expect(t).toBeLessThan(6.5);
    await expect(page.locator('#repairPrompt')).toContainText('Reparér båd?');
    await shot(page, boat + '-2-spoerg');
    await page.keyboard.press('j');
    await whole(page);
    await shot(page, boat + '-3-repareret');
    expect(errors).toEqual([]);
  });

  test(boat + ': sunk, asked and repaired by the button', async ({ page }) => {
    test.setTimeout(480000);
    const errors = await aboard(page, boat);
    const before = await look(page);
    await page.evaluate(() => { TackDamageView.force(3); const d = TackDamageView.run.d; d.fate = 'sink'; d.flood = 1; });
    await asked(page);
    await shot(page, boat + '-sunket-spoerg');
    await page.click('#repairPrompt button');
    await whole(page);
    // Open water under her: she was made whole where she lay.
    const after = await look(page);
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(30);
    expect(after.crew).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('R still starts over', async ({ page }) => {
  test.setTimeout(480000);
  const errors = await aboard(page, 'rib'), start = await look(page);
  await toShore(page);
  await page.evaluate(() => TackDamageView.force(3));
  await asked(page);
  await page.keyboard.press('r');
  await page.waitForFunction(() => !TackRepairPrompt.shown && !TackDamageView.run?.d.stage);
  const now = await look(page);
  expect(Math.hypot(now.x - start.x, now.y - start.y)).toBeLessThan(40);
  expect(errors).toEqual([]);
});

test('a crashed helicopter and float plane are made whole where they are', async ({ page }) => {
  test.setTimeout(480000);
  const errors = await aboard(page, 'rib');
  const ids = await page.evaluate(() => Object.keys(TackAirCraft).filter(id => TackAirCraft[id].physics?.CARD && TackAirCraft[id].build));
  for (const id of ids) {
    await page.evaluate(id => TackAirMode.enter(id, { state: SAILING_GAME.state, env: () => SAILING_GAME.env }), id);
    await page.waitForFunction(() => TackAirMode.active && SAILING_GAME.state.airborne);
    const at = await page.evaluate(() => { const s = TackAirMode.state; s.crashed = 'prøve'; return { x: s.x, y: s.y }; });
    await asked(page);
    await page.keyboard.press('j');
    await page.waitForFunction(() => TackAirMode.active && !TackAirMode.state.crashed && !TackRepairPrompt.shown);
    await page.waitForTimeout(1500);
    const now = await page.evaluate(() => ({ crashed: TackAirMode.state.crashed, x: TackAirMode.state.x, y: TackAirMode.state.y }));
    expect(now.crashed, id).toBeFalsy();
    expect(Math.hypot(now.x - at.x, now.y - at.y), id).toBeLessThan(400);
    await page.evaluate(() => TackAirMode.exit());
  }
  expect(errors).toEqual([]);
});

test('every boat is made whole on land without a fault', async ({ page }) => {
  test.setTimeout(900000);
  const { ids } = require('./boats.cjs');
  const errors = await aboard(page, 'speedboat');
  for (const id of ids) {
    await page.evaluate(id => document.querySelector('#boatPicker [data-boat="' + id + '"]').click(), id);
    await page.waitForFunction(id => SAILING_GAME.state.boatId === id && TackDamageView.run?.card.id === id, id);
    await toShore(page);
    await page.evaluate(() => { TackDamageView.force(3); TackRepairBoat(); });
    await page.waitForTimeout(1200);
    const now = await look(page);
    expect([now.x, now.y, now.theta, now.speed, now.heel].every(Number.isFinite), id).toBe(true);
    expect(now.depth, id).toBeGreaterThan(now.need);
    expect(now.stage, id).toBe(0);
  }
  expect(errors).toEqual([]);
});
