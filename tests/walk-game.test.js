// Going ashore in the game itself: made fast in Faaborg, ashore with E, thirty
// metres along the quay and back, aboard again, cast off and away.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { moorInFaaborg, walkTo, place, findWay } = require('./fixtures/ashore');
const { introOption } = require('../scripts/browser-setup.cjs');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader', '--use-angle=metal'] } });

let server;
const PORT = String(34870 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

for (const boat of ['rib', 'dinghy']) test(boat + ': ashore, along the quay, back aboard and off again', async ({ page }) => {
  test.setTimeout(600000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  const quay = await moorInFaaborg(page, 'http://127.0.0.1:' + PORT, boat);
  const moored = await page.evaluate(() => ({ x: SAILING_GAME.state.x, y: SAILING_GAME.state.y }));

  // The RIB by H and then E, the dinghy by a short press on E.
  if (boat === 'rib') await page.keyboard.press('KeyH');
  await page.keyboard.press('KeyE');
  await expect(page.locator('body')).toHaveClass(/on-foot/);
  await expect(page.locator('#sailingDock')).toBeHidden();
  // The physics is told that nobody is at the helm.
  await expect.poll(() => page.evaluate(() => SAILING_GAME.state.ashore)).toBe(true);
  // Over the side and up.
  await page.waitForTimeout(2800);
  // Dragging turns him, and A steps to the side without turning him.
  const before = await place(page);
  await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.move(740, 300, { steps: 8 }); await page.mouse.up();
  await expect.poll(async () => Math.abs((await place(page)).turn - before.turn)).toBeGreaterThan(.1);
  const turned = await place(page);
  await page.keyboard.down('KeyA'); await page.waitForTimeout(400); await page.keyboard.up('KeyA');
  expect((await place(page)).turn).toBe(turned.turn);
  const from = await place(page);
  // Thirty metres along the quay, and back to the boat.
  await walkTo(page, quay.along(2));
  const start = await place(page);
  // Walking is about 5 km/h.
  expect(await walkTo(page, quay.along(12))).toBeLessThan(1.6);
  // Running forward is between 15 and 20 km/h. He is faced along the quay first.
  const on = quay.along(32);
  await page.evaluate(to => { const w = SAILING_GAME.walker; w.turn = w.face = Math.atan2(to.y - w.at.y, to.x - w.at.x); }, on);
  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW');
  await page.waitForFunction(() => SAILING_GAME.walker.pace > 4.5 && SAILING_GAME.walker.pace < 5.6, null, { timeout: 30000 });
  await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
  await walkTo(page, on, 1.5, true);
  const far = await place(page);
  expect(Math.hypot(far.x - start.x, far.y - start.y)).toBeGreaterThan(28);
  // Too far to get aboard, and the keys of the boat do nothing.
  await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyM');
  await expect(page.locator('body')).toHaveClass(/on-foot/);
  await walkTo(page, quay.along(8));
  await walkTo(page, from, 1.2);
  const held = await page.evaluate(() => ({ x: SAILING_GAME.state.x, y: SAILING_GAME.state.y, lines: SAILING_GAME.state.gear.berth.lines.length }));
  expect(Math.hypot(held.x - moored.x, held.y - moored.y)).toBeLessThan(1.5);
  expect(held.lines).toBe(4);

  await page.keyboard.press('KeyE');
  await expect(page.locator('body')).not.toHaveClass(/on-foot/);
  expect(await page.evaluate(() => SAILING_GAME.state.ashore)).toBeFalsy();
  await expect(page.locator('#sailingDock, #craftLever').first()).toBeVisible();
  // Ashore also as a number in the harbour group: H, then 6. Aboard again with E.
  await page.waitForFunction(() => SAILING_GAME.walker.spot, null, { timeout: 30000 });
  await page.keyboard.press('KeyH');
  await expect(page.locator('.key-line')).toContainText('Gå i land');
  await page.keyboard.press('Digit6');
  await expect(page.locator('body')).toHaveClass(/on-foot/);
  await expect(page.locator('.key-line')).toBeHidden();
  await page.waitForTimeout(2800);
  await page.keyboard.press('KeyE');
  await expect(page.locator('body')).not.toHaveClass(/on-foot/, { timeout: 30000 });
  // Cast off, and under way.
  if (boat === 'rib') {
    // The lines are the first in the harbour group.
    await page.keyboard.press('KeyH');
    await page.keyboard.press('Digit4');
    await page.waitForFunction(() => !SAILING_GAME.state.gear.berth, null, { timeout: 30000 });
    await page.keyboard.press('Escape');
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowUp');
  } else await page.evaluate(() => { const s = SAILING_GAME.state; TackGear.order('berth', false); });
  await page.waitForFunction(() => !SAILING_GAME.state.gear.berth, null, { timeout: 30000 });
  await page.waitForFunction(([x, y]) => Math.hypot(SAILING_GAME.state.x - x, SAILING_GAME.state.y - y) > 1, [moored.x, moored.y], { timeout: 45000 });
  expect(errors).toEqual([]);
});

// Into another boat: from his own to one asleep, which becomes his.
test('aboard a sleeping boat: she is his, his own is left, and he casts off and away', async ({ page }) => {
  test.setTimeout(900000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  await moorInFaaborg(page, 'http://127.0.0.1:' + PORT, 'rib');
  const old = await page.evaluate(() => ({ x: SAILING_GAME.state.x, y: SAILING_GAME.state.y }));
  await page.keyboard.press('KeyH');
  await page.keyboard.press('KeyE');
  await expect(page.locator('body')).toHaveClass(/on-foot/);
  await page.waitForTimeout(2800);
  // A sailing boat at the far jetty, some hundred metres round the harbour. The
  // most of the way is walked by the walker's own steps, the last by the keys.
  const found = await page.evaluate(findWay, 'folkboat');
  expect(found).toBeTruthy();
  const rest = await page.evaluate(way => {
    const w = SAILING_GAME.walker;
    for (const to of way.slice(0, -6)) for (let i = 0; i < 100 && Math.hypot(to.x - w.at.x, to.y - w.at.y) > .3; i++) {
      const far = Math.hypot(to.x - w.at.x, to.y - w.at.y), step = Math.min(.1, far);
      w.at = w.walk.move(w.at, (to.x - w.at.x) / far * step, (to.y - w.at.y) / far * step, SAILING_GAME.state.tow);
    }
    const end = way.at(-7);
    return { off: Math.hypot(end.x - w.at.x, end.y - w.at.y), way: way.slice(-6) };
  }, found.way);
  expect(rest.off).toBeLessThan(.7);
  for (const to of rest.way) await walkTo(page, to, .7);
  await expect(page.locator('#walkPanel .walk-act')).toContainText('Gå om bord i ' + found.name);
  await page.keyboard.press('KeyE');
  await expect(page.locator('body')).not.toHaveClass(/on-foot/, { timeout: 60000 });
  await page.waitForFunction(id => SAILING_GAME.state.boatId === id, found.id);
  await page.waitForTimeout(3000);
  const now = await page.evaluate(([old, found]) => {
    const s = SAILING_GAME.state, list = TackSleepers.of(SailingTown.port);
    return { moved: Math.hypot(s.x - found.x, s.y - found.y), turned: Math.abs(Math.atan2(Math.sin(s.theta - found.theta), Math.cos(s.theta - found.theta))),
      phase: s.gear.berth.phase, left: list.filter(b => b.id === 'rib' && Math.hypot(b.x - old.x, b.y - old.y) < .5).length,
      double: list.filter(b => Math.hypot(b.x - s.x, b.y - s.y) < 1.5).length };
  }, [old, found]);
  expect(now.moved).toBeLessThan(1);
  expect(now.turned).toBeLessThan(.25);
  expect(now).toMatchObject({ phase: 'fast', left: 1, double: 0 });
  await page.evaluate(() => TackGear.order('berth', false));
  await page.waitForFunction(() => !SAILING_GAME.state.gear.berth, null, { timeout: 60000 });
  // Under way: by the engine if she has one, else by her sails.
  // Under way by her sails: the sheet is hauled in.
  await page.evaluate(() => { const i = document.getElementById('sheetControl'); i.value = '70'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForFunction(([x, y]) => Math.hypot(SAILING_GAME.state.x - x, SAILING_GAME.state.y - y) > 2, [found.x, found.y], { timeout: 120000 });
  expect(errors).toEqual([]);
});

// Other players see the sailor who is ashore: the empty helm and the walking figure.
test('a friend sees the sailor walking ashore, and the helm empty', async ({ browser }) => {
  test.setTimeout(600000);
  const services = [['server/index.js', { PORT: '33140' }], ['server/static.js', { FRONTEND_PORT: '34140' }]]
    .map(([file, env]) => spawn(process.execPath, [file], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] }));
  const contexts = [], pages = [], errors = [];
  try {
    await Promise.all(services.map(p => new Promise((resolve, reject) => { p.stdout.once('data', resolve); p.once('error', reject); })));
    for (let i = 0; i < 2; i++) {
      const context = await browser.newContext({ viewport: { width: 800, height: 500 } }), page = await context.newPage();
      contexts.push(context); pages.push(page);
      await page.addInitScript(() => { window.FRI_VIND_REALTIME_URL = 'ws://127.0.0.1:33140'; });
      page.on('pageerror', e => errors.push(e.stack || e.message));
      await page.goto('http://127.0.0.1:34140');
      await page.waitForFunction(() => window.SAILING_GAME);
      await (await introOption(page, '#introLobby')).click();
      await page.fill('#lobbyName', i ? 'Gæst' : 'Vært');
      if (!i) await page.click('#lobbyCreate');
      else { await page.click('#lobbyTabJoin'); await page.fill('#lobbyCodeInput', await pages[0].locator('#lobbyCode').innerText()); await page.click('#lobbyJoin'); }
      await expect(page.locator('#lobbyRoom')).toBeVisible();
    }
    const [host, guest] = pages;
    await host.click('#lobbySail');
    for (const page of pages) await page.waitForFunction(() => FriVindLobby.fleet.actors.size === 1 && FriVindLobby.fleet.synced, null, { timeout: 120000 });
    // The boats start in open water here, so he is put on foot beside his own.
    await host.bringToFront();
    await host.evaluate(() => { const w = SAILING_GAME.walker, s = SAILING_GAME.state; w.stepAshore({ x: s.x + 3, y: s.y + 3, h: 1.2 }); });
    // Over the side first: only then is it told where he stands.
    await host.waitForFunction(() => !SAILING_GAME.walker.hop && SAILING_GAME.state.foot, null, { timeout: 120000 });
    await guest.bringToFront();
    await guest.waitForFunction(() => [...FriVindLobby.fleet.boats.values()].some(s => s.ashore && s.foot?.length === 6)
      && SAILING_GAME.walker.others.figures.size === 1 && [...FriVindLobby.fleet.actors.values()][0].unmanned, null, { timeout: 120000 });
    await host.bringToFront();
    await host.evaluate(() => SAILING_GAME.walker.reset());
    await guest.bringToFront();
    await guest.waitForFunction(() => SAILING_GAME.walker.others.figures.size === 0 && ![...FriVindLobby.fleet.actors.values()][0].unmanned, null, { timeout: 120000 });
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(contexts.map(c => c.close()));
    for (const s of services) s.kill();
  }
});
