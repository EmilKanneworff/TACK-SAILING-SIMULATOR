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
  for (const key of ['KeyM', 'Digit4', 'Escape']) await page.keyboard.press(key);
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

// Measured against the sea as it is drawn, at each blade, straight after a picture.
for (const [name, weather] of [['calm water', { speed: .3, waveHeight: .04, chop: 0 }], ['waves', { speed: 8, waveHeight: 1, chop: .55 }]]) {
  test('the blades are buried in the drive and clear in the recovery, in ' + name, async ({ page }) => {
    test.setTimeout(240000);
    await page.goto('http://127.0.0.1:' + PORT);
    await page.waitForFunction(() => window.SAILING_GAME, null, { timeout: 60000 });
    await page.evaluate(() => { const pick = document.getElementById('introBoat'); pick.value = 'longship'; pick.onchange(); });
    const blow = () => page.evaluate(w => Object.assign(SAILING_GAME.env, { gusts: 0, direction: 200, ...w }), weather);
    await blow(); await page.click('#startButton'); await blow();
    await page.evaluate(() => Object.assign(SAILING_GAME.state, { x: 200, y: -3000 }));
    for (const key of ['KeyM', 'Digit4', 'Escape']) await page.keyboard.press(key);
    await page.waitForFunction(() => SAILING_GAME.state.oars?.out === 1, null, { timeout: 90000 });
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction(() => SAILING_GAME.state.oars.rate > 10, null, { timeout: 90000 });
    await page.keyboard.up('ArrowUp');
    await page.evaluate(() => {
      const world = SAILING_GAME.scene, update = world.update.bind(world), seen = window.blades = { drive: 0, driveBad: 0, loomWet: 0, air: 0, airBad: 0, eddies: 0, short: 0 };
      const at = new THREE.Matrix4(), point = new THREE.Vector3(), { length, loom } = world.model.oars, out = length - loom;
      world.update = (s, env, ...rest) => {
        update(s, env, ...rest);
        const oars = world.boatRoot.getObjectByName('longship-oars'), P = world.P, phase = s.oars.phase;
        const sea = { ...env, waveCurrent: s.seaState, waveCurrentRate: s.seaStateRate || 0, waveProfile: s.waveProfile };
        seen.eddies += world.longship.puddleCount;
        const drive = phase > .02 && phase < .34, air = phase > .52 && phase < .80;
        if (!drive && !air) return;
        const height = P.waterForInstant(s.time, sea)?.height ?? P.waveHeightAt;
        oars.updateWorldMatrix(true, false);
        for (let i = 0; i < oars.count; i++) {
          oars.getMatrixAt(i, at); at.premultiply(oars.matrixWorld);
          // How far under water a point of the oar is; the matrix holds any slide through the port.
          const depth = x => { point.set(x, 0, 0).applyMatrix4(at); return height(point.x, -point.z, s.time, sea) + world.hullWater.contactHeight(point.x, -point.z) - point.y; };
          // Heeled far enough, a man cannot lower his blade to the sea.
          if (drive && world.longship.dip[i] > 35.9 * Math.PI / 180) seen.short++;
          else if (drive) { seen.drive++; if (depth(out - .9) < .01 || depth(out) < .08) seen.driveBad++; if (depth(out - 2.2) > 0) seen.loomWet++; }
          else { seen.air++; if (depth(out - .9) > -.1 || depth(out) > -.1) seen.airBad++; }
        }
      };
    });
    await page.waitForFunction(() => blades.drive > 1500 && blades.air > 1500, null, { timeout: 150000 });
    const seen = await page.evaluate(() => blades);
    expect(seen.driveBad / seen.drive).toBeLessThan(.03);
    expect(seen.short / (seen.short + seen.drive)).toBeLessThan(.2);
    // In waves a crest may reach up the loom where the port lies low.
    expect(seen.loomWet / seen.drive).toBeLessThan(.1);
    expect(seen.airBad / seen.air).toBeLessThan(.02);
    expect(seen.eddies).toBeGreaterThanOrEqual(60);
  });
}
