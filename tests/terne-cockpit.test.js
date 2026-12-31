// From the pilot's seat of the Terne every dial on the panel can be read. The
// door panels were laid across the cabin and hid the tachometer: each dial is
// looked at along a ray from the eye, and what stands in the way is counted.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 760, height: 480 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34170 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

test('from the seat no dial is hidden, and the tachometer not at all', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: { speed: 3, direction: 250, waveHeight: 0, chop: 0, gusts: 0 }, personal: { quality: 'low', difficulty: 'easy', volume: 0 } })));
  await page.goto('http://127.0.0.1:' + PORT + '/');
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .3);
  await page.evaluate(() => TackAirMode.enter('terne', { get state() { return SAILING_GAME.state; }, env: () => SAILING_GAME.env, bottom: () => {} }));
  await page.waitForTimeout(500);
  await page.evaluate(() => { TackAirMode.mode.camera = 1; });
  await page.waitForFunction(() => TackAirMode.mode.cockpit && TackAirCraft.terne._model.inside.visible);
  await page.waitForTimeout(300);
  const hidden = await page.evaluate(() => {
    const m = TackAirCraft.terne._model, w = SAILING_GAME.scene, T = w.T, ray = new T.Raycaster(), eye = w.camera.getWorldPosition(new T.Vector3());
    m.group.updateMatrixWorld(true);
    const skip = new Set([m.gauges.mesh, m.gauges.compassMesh, m.glass]), meshes = [];
    m.group.traverse(o => { if (o.isMesh && o.visible && !skip.has(o)) meshes.push(o); });
    // Where the dials are painted on the panel (seaplane-model.js), x forward, y up, z to starboard.
    const dials = { asi: [-.31, .79, .038], attitude: [-.22, .79, .038], altimeter: [-.13, .79, .038], turn: [-.31, .70, .038], heading: [-.22, .70, .038], vsi: [-.13, .70, .038], tach: [-.13, .615, .031], engine: [-.395, .735, .04], clock: [-.395, .82, .024] };
    const out = {};
    for (const [name, [z, y, r]] of Object.entries(dials)) {
      let shut = 0;
      for (let i = 0; i <= 16; i++) {
        const a = i / 16 * Math.PI * 2, far = i === 16 ? 0 : r * .85, at = m.group.localToWorld(new T.Vector3(1.12, y + Math.sin(a) * far, z + Math.cos(a) * far));
        const d = at.clone().sub(eye), length = d.length();
        ray.set(eye, d.normalize()); ray.far = length - .004;
        if (ray.intersectObjects(meshes, false).length) shut++;
      }
      out[name] = +(shut / 17).toFixed(2);
    }
    return out;
  });
  // The glare shield may take the top of the highest dial, as in a real 172.
  for (const [name, part] of Object.entries(hidden)) expect(part, name).toBeLessThanOrEqual(1 / 3);
  expect(hidden.tach).toBe(0);
  expect(errors).toEqual([]);
});
