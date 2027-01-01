// A craft in the air moves in every picture. The physics takes sixty steps a
// second and a screen may show 120 or 144 pictures: drawn at the latest step,
// she stood still in every other picture and jumped in the next.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 760, height: 480 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34180 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

for (const id of ['libel', 'terne']) test(id + ' moves evenly on a screen of 120 pictures a second', async ({ page }) => {
  test.setTimeout(180000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // The browser's clock for pictures, made to tick 120 times a second however
  // fast this machine draws.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    let last, clock;
    window.requestAnimationFrame = cb => raf(t => {
      if (t !== last) { last = t; clock = clock === undefined ? t : clock + 1000 / 120; }
      cb(clock);
      const a = window.TackAirMode, seen = window.__seen;
      // Two callbacks share a picture; the game's is the one that draws.
      if (seen && a?.active && a.mode.model) { const p = a.mode.model.group.position; if (seen.t !== clock && seen.game === cb) { seen.t = clock; seen.at.push([p.x, p.y, p.z]); } }
      if (seen && !seen.game && cb.name === 'frame' && String(cb).includes('fixedStep')) seen.game = cb;
    });
    localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: { speed: 3, direction: 250, waveHeight: 0, chop: 0, gusts: 0 }, personal: { quality: 'low', difficulty: 'easy', volume: 0 } }));
  });
  await page.goto('http://127.0.0.1:' + PORT + '/');
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .3);
  await page.evaluate(id => {
    TackAirMode.enter(id, { get state() { return SAILING_GAME.state; }, env: () => SAILING_GAME.env, bottom: () => {} });
    const s = TackAirMode.mode.s, a = TackAir.angles(s.q).theta;
    Object.assign(s, { z: 120, vx: 40 * Math.cos(a), vy: 40 * Math.sin(a), onGround: false, onWater: false, airborne: true, engineOn: true, engineStart: 1 });
    if (id === 'libel') Object.assign(s, { rotorSpeed: s.card.rotor.rpm * Math.PI / 30, collective: TackHelicopter.hoverCollective(s, s.card) });
    else Object.assign(s, { rpm: 2400, throttle: .75, waterRudder: false });
  }, id);
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__seen = { at: [] }; });
  await page.waitForFunction(() => __seen.at.length > 60, null, { timeout: 120000 });
  const { still, mean } = await page.evaluate(() => {
    const at = __seen.at.slice(0, 61), d = at.slice(1).map((p, i) => Math.hypot(p[0] - at[i][0], p[1] - at[i][1], p[2] - at[i][2]));
    const mean = d.reduce((a, b) => a + b, 0) / d.length;
    return { mean, still: d.filter(x => x < .25 * mean).length };
  });
  expect(mean, 'she is flying').toBeGreaterThan(.05);
  expect(still, 'pictures in which she stands still').toBeLessThanOrEqual(3);
  expect(errors).toEqual([]);
});
