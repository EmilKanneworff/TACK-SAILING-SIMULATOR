// In the game itself: a RIB pushed straight at a jetty stays on her own side.
// The places are written here in the chart's metres. A dock's line is already
// in the world's metres: the harbour's cx and cy are not to be added to it.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader', '--use-angle=metal'] } });

let server;
const PORT = String(34180 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

const JETTIES = [
  { name: 'a fixed jetty', line: [[-363.56, 172.65], [-379.06, 150.54]], floating: false },
  { name: 'a floating jetty', line: [[-306.5, 83.8], [-263.2, 54.9]], floating: true },
];
for (const jetty of JETTIES) test('the RIB stops against ' + jetty.name, async ({ page }) => {
  test.setTimeout(240000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: { speed: 0, direction: 270, waveHeight: 0, chop: 0, gusts: 0 }, personal: { difficulty: 'easy', volume: 0 } })));
  await page.goto('http://127.0.0.1:' + PORT + '/');
  await page.waitForFunction(() => window.SAILING_GAME && !document.getElementById('startButton').disabled);
  await page.evaluate(() => document.querySelector('#boatPicker [data-boat="rib"]').click());
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > 1, null, { timeout: 120000 });
  const [a, b] = jetty.line, length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = -(b[1] - a[1]) / length, ny = (b[0] - a[0]) / length;
  // From whichever side has water seven metres out.
  const side = await page.evaluate(([mx, my, nx, ny]) => [1, -1].find(k => [3, 5, 7, 9].every(r => SailingWorld.heightAt(mx + nx * k * r, my + ny * k * r) < -.8)), [mx, my, nx, ny]);
  expect(side).toBeTruthy();
  const begun = await page.evaluate(([x, y, theta]) => {
    const s = SAILING_GAME.state;
    Object.assign(s, { x, y, theta, vx: Math.cos(theta) * 3.5, vy: Math.sin(theta) * 3.5, omega: 0 });
    return s.time;
  }, [mx + nx * side * 7, my + ny * side * 7, Math.atan2(-ny * side, -nx * side)]);
  await page.waitForFunction(t => SAILING_GAME.state.time > t + 6, begun, { timeout: 120000 });
  const out = await page.evaluate(([mx, my, nx, ny]) => (SAILING_GAME.state.x - mx) * nx + (SAILING_GAME.state.y - my) * ny, [mx, my, nx, ny]);
  expect(out * side, 'metres from the middle of the jetty, on her own side').toBeGreaterThan(1);
  // A floating jetty lies low: there is nothing a metre over the water.
  if (jetty.floating) expect(await page.evaluate(([x, y]) => SailingContact.solidAt(x, y, .9), [mx, my])).toBeNull();
  expect(errors).toEqual([]);
});
