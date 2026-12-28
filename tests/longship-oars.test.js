// The inboard ends of the longship's oars: port and starboard never meet.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 960, height: 540 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34900 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

test('the looms stay on their own side of the longship all through the stroke', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME, null, { timeout: 60000 });
  await page.evaluate(() => { const pick = document.getElementById('introBoat'); pick.value = 'longship'; pick.onchange(); });
  await page.click('#startButton');
  await page.keyboard.press('KeyM');
  await page.waitForFunction(() => SAILING_GAME.state.oars?.out === 1, null, { timeout: 60000 });
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => SAILING_GAME.state.oars.rate > 10, null, { timeout: 60000 });
  // The nearest any handle comes to the other side, over a few strokes.
  const nearest = await page.evaluate(async () => {
    const oars = SAILING_GAME.scene.boatRoot.getObjectByName('longship-oars'), { loom } = SAILING_GAME.scene.model.oars;
    const at = new THREE.Matrix4(), end = new THREE.Vector3(), from = SAILING_GAME.state.time;
    let least = Infinity;
    while (SAILING_GAME.state.time < from + 5) {
      for (let i = 0; i < oars.count; i++) {
        oars.getMatrixAt(i, at);end.set(-loom, 0, 0).applyMatrix4(at);
        least = Math.min(least, end.z * (i < oars.count / 2 ? -1 : 1));
      }
      await new Promise(requestAnimationFrame);
    }
    return least;
  });
  expect(nearest).toBeGreaterThan(.02);
});
