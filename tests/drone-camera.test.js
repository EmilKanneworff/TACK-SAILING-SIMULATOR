// The drone camera: the sixth view on C. It flies aslant behind and out to one
// side, keeps the horizon level, stays clear of the water, keeps the boat in the
// picture and swings round after a turn a moment late, on every kind of boat.
const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url'); const path = require('node:path');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

const look = page => page.evaluate(() => {
  const g = SAILING_GAME, cam = g.scene.camera, s = g.state, THREE = globalThis.THREE;
  const boat = new THREE.Vector3(s.x, 0, -s.y).project(cam), ahead = cam.getWorldDirection(new THREE.Vector3());
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  const sea = SailPhysics.waveHeightAt(cam.position.x, -cam.position.z, s.time, g.env);
  const behind = (cam.position.x - s.x) * Math.cos(s.theta) + (-cam.position.z - s.y) * Math.sin(s.theta);
  return { name: document.getElementById('cameraButton').getAttribute('aria-label'), x: boat.x, y: boat.y, z: boat.z, clear: cam.position.y - sea,
    roll: right.y, bearing: Math.atan2(-ahead.z, ahead.x), theta: s.theta, behind, height: cam.position.y };
});

for (const boat of ['laser', 'dinghy', 'ac75', 'windsurfer', 'ferry', 'rib', 'jetski', 'mahogni']) {
  test(`the drone follows ${boat} from aslant behind with a level horizon`, async ({ page }) => {
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(path.resolve('index.html')).href);
    await page.waitForFunction(() => window.SAILING_GAME && !document.getElementById('startButton').disabled);
    await page.evaluate(b => { const s = document.getElementById('introBoat'); s.value = b; s.onchange(); }, boat);
    await page.click('#startButton');
    await page.evaluate(() => { const s = SAILING_GAME.state; s.x = 0; s.y = -13000; Object.assign(SAILING_GAME.env, { speed: 7, direction: 200, gusts: 0 }); });
    for (let i = 0; i < 5; i++) await page.keyboard.press('KeyC');
    await page.waitForTimeout(2500);
    const v = await look(page);
    expect(v.name).toBe('Kamera: Drone. Skift kamera');
    expect(Math.abs(v.x), 'boat across the picture').toBeLessThan(.7);
    expect(Math.abs(v.y), 'boat up and down the picture').toBeLessThan(.7);
    expect(v.z).toBeLessThan(1);
    expect(v.clear, 'above the sea').toBeGreaterThan(1);
    expect(Math.abs(v.roll), 'level horizon').toBeLessThan(.01);
    expect(v.behind, 'behind her').toBeLessThan(0);
    expect(v.height, 'up in the air').toBeGreaterThan(8);
    // The choice is kept for the next visit.
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('fri-vind.settings.v3') || '{}').personal?.camera)).toBe(5);
    expect(await page.evaluate(() => SailingSettings.personal({ camera: 5 }).camera)).toBe(5);
    expect(errors).toEqual([]);
  });
}

test('the drone swings round after a turn a moment late, as a real one does', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(pathToFileURL(path.resolve('index.html')).href);
  await page.waitForFunction(() => window.SAILING_GAME && !document.getElementById('startButton').disabled);
  await page.evaluate(() => { const s = document.getElementById('introBoat'); s.value = 'rib'; s.onchange(); });
  await page.click('#startButton');
  await page.evaluate(() => { const s = SAILING_GAME.state; s.x = 0; s.y = -13000; });
  for (let i = 0; i < 5; i++) await page.keyboard.press('KeyC');
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(3000); await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(3000);
  const before = await look(page);
  // Turn her through a quarter at once: the drone must not jump with her.
  await page.evaluate(() => { const s = SAILING_GAME.state, sp = Math.hypot(s.vx, s.vy); s.theta += Math.PI / 2; s.vx = sp * Math.cos(s.theta); s.vy = sp * Math.sin(s.theta); });
  await page.waitForTimeout(250);
  const soon = await look(page);
  const turned = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  expect(turned(soon.bearing, before.bearing), 'not at once').toBeLessThan(Math.PI / 4);
  await page.waitForTimeout(6000);
  const later = await look(page);
  expect(turned(later.bearing, before.bearing), 'round after her').toBeGreaterThan(Math.PI / 3);
  expect(Math.abs(later.x)).toBeLessThan(.7);
  expect(errors).toEqual([]);
});
