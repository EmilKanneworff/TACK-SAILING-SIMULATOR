// The island ferries out on their lines in the game (assets/ferry-traffic.js):
// drawn, on the chart, alongside with lines and ramp, a long blast as they
// leave, five short ones for a boat in their way, and a boat that meets one is
// pushed aside.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: '34178' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

// Set the clock so that Lillebjørn is `t` seconds after she cast off on her
// first summer trip; `b.legs` are her day's legs in order, with their times.
const at = (page, t) => page.evaluate(t => { const L = TackFerryLines, l = L.LINES[0], b = L.build(l), go = L.danish(Date.now() / 1000).midnight + b.legs[0].go, off = Date.now() / 1000 - (go + new Function('b', 'return ' + t)(b)); L.clock = () => Date.now() / 1000 - off; }, t);
const ferry = page => page.evaluate(() => { const s = TackFerryTraffic.fleet?.boats.get('ferry-bjorno'), a = TackFerryTraffic.shown.find(f => f.line === 'bjorno'); return s && { moored: s.motor.moored, ramp: s.motor.ramp, horn: s.motor.horn || 0, leaves: a.leaves, alongside: a.alongside, x: a.x, y: a.y, theta: a.theta }; });

test('the ferries sail by the clock: alongside with lines and ramp, a blast as they go, five for a boat in the way', async ({ page }) => {
  test.setTimeout(120000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:34178'); await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(() => document.querySelector('#boatPicker [data-boat="folkboat"]').click());
  await page.click('#startButton'); await page.waitForFunction(() => SAILING_GAME.state.time > 1);
  await page.waitForFunction(() => TackFerryTraffic.fleet?.boats.size === 2);
  expect((await page.evaluate(() => TackFerryTraffic.fleet.mapBoats().map(b => b.player?.name))).sort()).toEqual(['Bjørnø-færgen', 'Lyø-færgen']);
  // Twenty seconds alongside at Bjørnø: lines on, ramp down.
  await at(page, 'b.legs[0].leg.time+20');
  await expect.poll(async () => (await ferry(page)).ramp, { timeout: 30000 }).toBeGreaterThan(.98);
  expect((await ferry(page)).moored).toBe('bjorno-havn');
  // Ten seconds before she goes: the ramp comes up, the horn sounds, the lines come in.
  await at(page, 'b.legs[1].go-b.legs[0].go-12');
  await expect.poll(async () => (await ferry(page)).ramp, { timeout: 15000 }).toBeLessThan(.02);
  await expect.poll(async () => (await ferry(page)).horn, { timeout: 15000 }).toBeGreaterThanOrEqual(1);
  await expect.poll(async () => (await ferry(page)).moored, { timeout: 15000 }).toBe(null);
  // Out at sea with a boat lying fifty metres ahead of her: short blasts, and she pushes through.
  await at(page, 'b.legs[1].go-b.legs[0].go+b.legs[1].leg.time*.5');
  await page.waitForTimeout(500);
  const from = await page.evaluate(() => { const f = TackFerryTraffic.shown.find(f => f.line === 'bjorno'), s = SAILING_GAME.state; s.x = f.x + Math.cos(f.theta) * 30; s.y = f.y + Math.sin(f.theta) * 30; s.theta = f.theta + Math.PI / 2; s.vx = s.vy = 0; return [s.x, s.y]; });
  let blasts = 0, least = 99;
  for (let i = 0; i < 60; i++) {
    const r = await page.evaluate(() => { const f = TackFerryTraffic.shown.find(f => f.line === 'bjorno'), s = SAILING_GAME.state; return { horn: TackFerryTraffic.fleet.boats.get('ferry-bjorno').motor.horn, d: Math.hypot(f.x - s.x, f.y - s.y) }; });
    if (r.horn >= 1) blasts++; least = Math.min(least, r.d); await page.waitForTimeout(150);
  }
  const moved = await page.evaluate(from => Math.hypot(SAILING_GAME.state.x - from[0], SAILING_GAME.state.y - from[1]), from);
  expect(blasts).toBeGreaterThan(3);
  expect(least).toBeGreaterThan(2);
  expect(moved).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});
