// The drawn propellers of every motorboat stay under the drawn sea, at rest and
// under way at normal trim, on calm water.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34750 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

// How far below the sea the highest blade tip of each drawn propeller is, in metres.
const tips = page => page.evaluate(() => {
  const w = SAILING_GAME.scene, s = SAILING_GAME.state, c = w.model, v = new w.T.Vector3(), found = [];
  w.boatRoot.updateMatrixWorld(true);
  const add = (node, radius) => {
    node.getWorldPosition(v);
    found.push(w.P.waveHeightAt(v.x, -v.z, s.time, SAILING_GAME.env) + w.hullWater.contactHeight(v.x, -v.z) - v.y - radius);
  };
  if (c.id === 'rib') w.craft.engines.forEach(e => add(e.propeller, .197));
  else if (c.id === 'gummi') add(w.craft.motor.propeller, .128);
  // The jet ski has a pump: its nozzle stands for the propeller.
  else w.hull.traverse(o => {
    if (o.name === 'mahogni-propeller') add(o, c.propulsion.diameter / 2);
    else if (o.name === 'jetski-nozzle') add(o, 0);
    else if (c.id === 'ferry' && o.isMesh && Math.abs(o.position.x + 5.12) < .001 && Math.abs(o.position.y + 1.35) < .001) add(o, c.propulsion.diameter / 2);
  });
  return found;
});

for (const [boat, count] of [['rib', 2], ['gummi', 1], ['jetski', 1], ['mahogni', 2], ['ferry', 1]]) {
  test(boat + ': the propellers are under the sea at rest and under way', async ({ page }) => {
    test.setTimeout(150000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + PORT);
    await page.waitForFunction(() => window.SAILING_GAME);
    await page.evaluate(id => { const pick = document.getElementById('introBoat'); pick.value = id; pick.onchange(); }, boat);
    await page.click('#startButton');
    await page.evaluate(() => { const s = SAILING_GAME.state; s.x = 0; s.y = -13000; Object.assign(SAILING_GAME.env, { speed: 1, waveHeight: .02, chop: 0 }); });
    await page.waitForTimeout(4000);
    const check = async () => {
      const found = await tips(page);
      expect(found).toHaveLength(count);
      for (const below of found) expect(below).toBeGreaterThan(0);
    };
    await check();
    await page.keyboard.down('ArrowUp');
    for (let i = 0; i < 6; i++) { await page.waitForTimeout(2500); await check(); }
    await page.keyboard.up('ArrowUp');
    expect(errors).toEqual([]);
  });
}
