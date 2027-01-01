// Choosing the helicopter or the seaplane does not stop the picture. The
// switch built her model, compiled its drawing programs, drew her cockpit and
// panel and learnt what stands about her, all in one picture: 133-150 ms on
// this machine, 400-483 ms with a processor four times slower. All of it is
// now made ready ahead while the boat sails; the worst picture is 17 ms.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34179 + Number(process.env.TEST_PARALLEL_INDEX || 0) * 20);
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

// Before the change the switch's worst picture was at least 133 ms here.
const LIMIT = 70;

for (const id of ['libel', 'terne']) test(id + ': the worst picture at the switch is under ' + LIMIT + ' ms', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: { speed: 3, direction: 250, waveHeight: 0, chop: 0, gusts: 0 }, personal: { quality: 'high', difficulty: 'easy', volume: 0 } }));
    window.__frames = [];
    const raf = window.requestAnimationFrame.bind(window);
    let last = 0;
    (function tick(t) { if (last) window.__frames.push([t, t - last]); last = t; raf(tick); })(0);
  });
  await page.goto('http://127.0.0.1:' + PORT + '/');
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .3);
  // Made ready while she sails, a slice at a time.
  await page.waitForFunction(() => TackAirMode.prepared !== false, null, { timeout: 60000, polling: 250 });
  await page.waitForTimeout(1000);
  const { worst, shown } = await page.evaluate(async id => {
    document.querySelector('[data-air="' + id + '"]')?.dispatchEvent(new PointerEvent('pointerenter'));
    await new Promise(r => setTimeout(r, 400));
    const t0 = performance.now();
    TackAirMode.enter(id, { get state() { return SAILING_GAME.state; }, env: () => SAILING_GAME.env, bottom: () => {} });
    await new Promise(r => setTimeout(r, 2500));
    const gaps = window.__frames.filter(([t]) => t > t0).slice(0, 20).map(f => f[1]);
    return { worst: Math.max(...gaps), shown: !!TackAirMode.mode.model?.group.parent };
  }, id);
  expect(shown, 'she is in the picture').toBe(true);
  expect(worst, 'the worst picture after the switch, ms').toBeLessThan(LIMIT);
  expect(errors).toEqual([]);
});
