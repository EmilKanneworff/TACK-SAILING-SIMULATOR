const { introOption } = require('../scripts/browser-setup.cjs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader'] } });

test('the sail plan strikes and sets the main and jib in the running game', async ({ page }) => {
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  await (await introOption(page, '#introBoat')).selectOption('yacht');
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .3);
  const full = await page.evaluate(() => SAILING_GAME.state.sail.main.area);
  await page.click('#sailPlanToggle');
  await page.click('#hoistMain');
  await page.click('#hoistJib');
  await expect(page.locator('#hoistMain')).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('#hoistJib')).toHaveAttribute('aria-pressed','false');
  await page.waitForFunction(() => SAILING_GAME.state.sailSet?.main === 0 && SAILING_GAME.state.sailSet.jib === 0);
  await expect(page.locator('#hoistMain small')).toHaveText('Nede');
  await expect(page.locator('#hoistJib small')).toHaveText('Rullet ind');
  expect(await page.evaluate(() => SAILING_GAME.state.sail.main.area)).toBeLessThan(full * .05);
  await page.click('#hoistMain');
  await page.waitForFunction(area => Math.abs(SAILING_GAME.state.sail.main.area - area) < .001, full, { timeout: 15000 });
});

test('the plotter shows real readings and a race draws laylines to the windward mark', async ({ page }) => {
  await page.goto(game);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .5);
  await page.click('#telemetryToggle');
  await expect(page.locator('#navDepth')).toContainText(' m');
  const shown = await page.evaluate(() => {
    const i = SailPhysics.instruments(SAILING_GAME.state, null, SAILING_GAME.env), text = id => document.getElementById(id).textContent;
    return { depth: SAILING_GAME.state.ground.depth, knots: i.knots, sog: text('navSog'), depthText: text('navDepth'),
      cog: text('navCog'), marks: [...document.querySelectorAll('#navReadings [data-mark]')].every(e => e.hidden) };
  });
  const number = text => parseFloat(text.replace(',', '.'));
  expect(Math.abs(number(shown.sog) - shown.knots)).toBeLessThan(.7);
  expect(Math.abs(number(shown.depthText) - shown.depth)).toBeLessThan(1.2);
  expect(shown.cog).toMatch(/^(\d{3}°|—)$/);
  expect(shown.marks).toBe(true);

  const lay = await page.evaluate(() => {
    const { map, state } = SAILING_GAME, D = Math.PI / 180, reach = SailingBoats.get('laser').upwindCourse * D;
    // Northerly wind, sailing on starboard tack, mark dead to windward.
    const probe = (x, y) => {
      map._layWind = null;
      const saved = [map.state, map.course];
      map.state = { ...state, boatId: 'laser', x: 0, y: 0, time: 5, wind: { ...state.wind, vx: 0, vy: -6, tws: 6, twa: reach } };
      map.course = { phase: 'racing', target: () => ({ x, y }) };
      map._drawLaylines();
      const result = map.layline;
      [map.state, map.course] = saved;
      return result;
    };
    return { reach, ahead: probe(0, 100), fetched: probe(100 * Math.sin(reach), 100 * Math.cos(reach)), downwind: probe(0, -100) };
  });
  expect(lay.ahead.metres).toBeCloseTo(50 / Math.cos(lay.reach), 5);
  expect(lay.ahead.reached).toBe(false);
  expect(lay.fetched.reached).toBe(true);
  expect(lay.downwind).toBeNull();
});

test('a shared race lists the sailors by the course they have left', async ({ page }) => {
  await page.goto(game);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .3);
  await expect(page.locator('#raceStandings')).toBeHidden();
  const rows = await page.evaluate(() => {
    const fleet = FriVindLobby.fleet, { course, state } = SAILING_GAME, route = course.model?.route?.length ? course.model.route
      : new SailingCourse(SAILING_GAME.env, 'course', 'gates').route;
    const near = (mark, metres) => ({ ...state, x: mark.x + metres, y: mark.y });
    const race = (index, extra = {}) => ({ index, phase: 'racing', started: true, finished: false, time: 60, ...extra });
    // The free start by the harbour lies close to the first mark. Hang back.
    Object.assign(state, near(route[0], -200));
    const saved = { route: course.route, players: fleet.players, races: fleet.races, boats: fleet.boats, id: fleet.id, inWorld: fleet.inWorld };
    Object.assign(course, { route });
    Object.assign(fleet, { inWorld: true, id: 'me', players: ['me', 'near', 'far', 'done'].map(id => ({ id, name: id, boat: 'laser' })),
      races: { me: race(0), near: race(1), far: race(1), done: race(route.length, { finished: true, time: 95 }) },
      boats: new Map([['near', near(route[1], 20)], ['far', near(route[1], 50)], ['done', near(route[0], 0)]]) });
    const order = SAILING_GAME.standings();
    Object.assign(course, { route: saved.route });
    delete saved.route; Object.assign(fleet, saved);
    return order.map(row => ({ id: row.id, left: row.left, time: row.time }));
  });
  expect(rows.map(row => row.id)).toEqual(['done', 'near', 'far', 'me']);
  expect(rows[0].time).toBe(95);
  expect(rows[2].left - rows[1].left).toBeCloseTo(30, 0);
});

test('spray and rain wet the lens in the cockpit and never in the outside views', async ({ page }) => {
  await page.goto(game);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .3);
  const drops = await page.evaluate(() => {
    const world = SAILING_GAME.scene, layer = document.getElementById('lensDrops');
    const near = world.sprayNear, count = mode => {
      layer.replaceChildren(); world.lensWet = 0;
      for (let i = 0; i < 300; i++) { world.sprayNear = 90; world.foamPoints.visible = true; world.updateLensDrops({ time: 1000 + i / 60 }, { cameraMode: mode }); }
      return layer.childElementCount;
    };
    const result = { cockpit: count(2), helm: count(4), side: count(3), follow: count(0) };
    world.sprayNear = near; world.lensTime = undefined;
    return result;
  });
  expect(drops.cockpit).toBeGreaterThan(3);
  expect(drops.cockpit).toBeLessThanOrEqual(12);
  expect(drops.helm).toBeGreaterThan(3);
  expect([drops.side, drops.follow]).toEqual([0, 0]);
});
