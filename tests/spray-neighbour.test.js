// Spray never shows through a boat: not her own, and not one lying close by.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 960, height: 600 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34900 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

for (const boat of ['mahogni', 'laser']) test(`no drop is drawn inside a hull, sailing the ${boat}`, async ({ page }) => {
  test.setTimeout(180000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME, null, { timeout: 90000 });
  await page.evaluate(id => document.querySelector('#boatPicker [data-boat="' + id + '"]').click(), boat);
  await page.click('#startButton');
  await page.evaluate(() => { const s = SAILING_GAME.state; s.x = 0; s.y = -13000; });
  await page.waitForFunction(() => SAILING_GAME.scene.hullWater.actors.get('local'), null, { timeout: 90000 });
  const drawn = await page.evaluate(() => {
    const w = SAILING_GAME.scene, s = SAILING_GAME.state, sea = w.hullWater;
    // Another boat lies 20 m north, a RIB heading east.
    const other = { x: s.x, y: s.y + 20 };
    sea.actors.set('near', { x: other.x, y: other.y, time: s.time, local: false, state: { theta: 0 }, actor: { model: SailingBoats.get('rib') } });
    const put = (x, y) => Object.assign(w.newDrop(), { x, y, h: 3, vx: 0, vy: 0, vh: 0, ax: 0, ay: 0, t: s.time, fall: 0, size: .05, alpha: 1, grow: 0, seed: 0, landing: null, life: 9 });
    const count = (x, y) => {
      w.spray = [put(x, y)];
      w.updateSprayGeometry(s, SAILING_GAME.env);
      return w.foamPoints.geometry.drawRange.count;
    };
    const out = { own: count(s.x, s.y), inOther: count(other.x, other.y), besideOther: count(other.x, other.y + 4) };
    sea.actors.delete('near');
    return out;
  });
  // A sailing boat's own deck still gets wet.
  expect(drawn).toEqual({ own: boat === 'mahogni' ? 0 : 1, inOther: 0, besideOther: 1 });
  expect(errors).toEqual([]);
});
