// What the flying craft crash into is what is drawn: two metres over a roof she
// flies clear, and into a wall she still crashes. In Faaborg the town's houses
// once reached up to 140 m over the ground, unseen.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 760, height: 480 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34190 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

for (const where of ['faaborg-havn', 'dyreborg-havn', 'horne-by', 'soeby-by']) test('over the roofs and into the walls of ' + where, async ({ page }) => {
  test.setTimeout(240000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: { speed: 0, direction: 250, waveHeight: 0, chop: 0, gusts: 0 }, personal: { quality: 'low', difficulty: 'easy', volume: 0 } })));
  await page.goto('http://127.0.0.1:' + PORT + '/');
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .3);
  // Fly up to the place, so that it is built as for anyone who comes flying.
  const list = await page.evaluate(where => {
    const port = SeaChart.ports.find(p => p.id === where), town = (IslandTowns || []).find(t => t.id === where);
    const houses = port ? [...(port.buildings || []), ...(port.town || [])] : town.houses, cx = port?.cx || 0, cy = port?.cy || 0;
    const list = houses.filter(h => h.length >= 9).map(h => ({ x: cx + h[5], y: cy + h[6], a: h[4], w: h[7], d: h[8] }));
    TackAirMode.enter('libel', { get state() { return SAILING_GAME.state; }, env: () => SAILING_GAME.env, bottom: () => {} });
    const s = TackAirMode.mode.s;
    Object.assign(s, { x: list[0].x, y: list[0].y, z: 250, vx: 0, vy: 0, vz: 0, onGround: false, engineOn: true, engineStart: 1, rotorSpeed: s.card.rotor.rpm * Math.PI / 30, collective: TackHelicopter.hoverCollective(s, s.card), hold: { x: list[0].x, y: list[0].y } });
    return list;
  }, where);
  await page.waitForTimeout(4000);
  const result = await page.evaluate(list => {
    const G = SAILING_GAME, world = TackAirMode.worldFor(G.env, G.state), clear = new TackCameraClear();
    // The highest that is drawn within r of a point.
    const drawn = (x, y, r) => { let high = -Infinity; for (let u = -r; u <= r; u++) for (let v = -r; v <= r; v++) if (u * u + v * v <= r * r) high = Math.max(high, clear.built(x + u, -(y + v))); return high; };
    const terrain = (x, y) => Math.max(0, SailingWorld.shownHeight(x, y), SailingTown.inside(x, y) ? SailingTown.height(x, y) : 0);
    const out = { over: 0, hit: [], walls: 0, struck: 0 };
    for (const h of list.filter((_, i) => i % Math.max(1, Math.floor(list.length / 40)) === 0)) {
      clear.scan = 0; clear.learn(G.scene, h.x, -h.y, 0, true); for (let n = 0; clear.queue.length && n < 3000; n++) clear.learn(G.scene, h.x, -h.y, 0);
      for (const id of ['libel', 'terne']) {
        const craft = TackAirCraft[id].physics, card = craft.CARD, reach = Math.ceil(id === 'libel' ? card.rotor.radius + 3 : card.span / 2 + 3);
        const roof = drawn(h.x, h.y, reach);
        if (!(roof > terrain(h.x, h.y) + 1)) continue;
        const low = Math.min(...(id === 'libel' ? card.skids.map(p => p[2]) : [card.floats.keel]));
        for (const over of [2, 5, 20]) {
          const s = craft.create(world, { x: h.x, y: h.y, z: roof + over - low, flying: true });
          if (id === 'terne') Object.assign(s, { vx: 30, onWater: false, airborne: true, engineOn: true, engineStart: 1, rpm: 2300, throttle: .7, waterRudder: false });
          craft.step(s, {}, world, 1 / 60, { difficulty: 'easy' });
          out.over++; if (s.crashed) out.hit.push([id, over, Math.round(h.x), Math.round(h.y), s.crashed]);
        }
      }
      // Into the long wall from twelve metres out, well below the eaves.
      const c = Math.cos(h.a), sn = Math.sin(h.a), z = terrain(h.x, h.y) + 2.3, from = h.d / 2 + 12;
      for (const side of [1, -1]) {
        const x = h.x - side * sn * from, y = h.y + side * c * from, card = TackHelicopter.CARD;
        if (world.obstacles(x, y, z, card.rotor.radius) || (world.ground(x, y) ?? -9) > z - 1.5) continue;
        const s = TackHelicopter.create(world, { x, y, z, flying: true });
        for (let i = 0; i < 150 && !s.crashed; i++) { Object.assign(s, { vx: side * sn * 10, vy: -side * c * 10, vz: 0, z }); TackHelicopter.step(s, {}, world, 1 / 60, { difficulty: 'easy' }); }
        out.walls++; if (s.crashed) out.struck++;
        break;
      }
    }
    return out;
  }, list);
  console.log(where, 'over the roofs', result.over, 'crashed', result.hit.length, 'walls', result.walls, 'struck', result.struck);
  expect(result.over).toBeGreaterThan(20);
  expect(result.hit).toEqual([]);
  expect(result.walls).toBeGreaterThan(3);
  expect(result.struck).toBe(result.walls);
  expect(errors).toEqual([]);
});
