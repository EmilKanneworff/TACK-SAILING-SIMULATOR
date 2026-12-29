// Gummibåd 380 in the game: F leans everybody forward, and a guest is moved by
// clicking him and then a free place.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34700 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

// Where a guest, or a ring, is on the screen.
const spotOnScreen = (page, what) => page.evaluate(what => {
  const scene = SAILING_GAME.scene, hull = scene.hull, box = scene.canvas.getBoundingClientRect();
  const object = what.person !== undefined ? hull.userData.guests.mesh.children.find(m => m.userData.index === what.person)
    : hull.getObjectByName('guest-spots').children.find(m => m.userData.spot === what.spot);
  const at = object.position.clone(); at.y += what.person !== undefined ? .3 : 0;
  hull.localToWorld(at).project(scene.camera);
  return [box.left + (at.x + 1) / 2 * box.width, box.top + (1 - at.y) / 2 * box.height];
}, what);

test('F leans them forward, and a click moves a guest while a drag only looks', async ({ page }) => {
  test.setTimeout(240000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + PORT);
  await page.evaluate(() => localStorage.setItem('tack.guests.v1', JSON.stringify({ gummi: '2,0,0,0,0' })));
  await page.reload();
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(() => { const pick = document.getElementById('introBoat'); pick.value = 'gummi'; pick.onchange(); });
  await page.click('#startButton');
  await page.evaluate(() => { const s = SAILING_GAME.state; s.x = 0; s.y = -13000; });
  await page.waitForFunction(() => SAILING_GAME.scene.hull.userData.guests?.mesh);
  await expect(page.locator('#gearDials [data-dial=lean]')).toBeVisible();
  await page.locator('#gearDials [data-dial=lean]').click();
  await page.waitForFunction(() => SAILING_GAME.state.motor?.lean > .95);
  await page.locator('#gearDials [data-dial=lean]').click();
  await page.waitForFunction(() => SAILING_GAME.state.motor?.lean < .05);
  // Seen from above and to the side, with nothing in front of the boat.
  await page.evaluate(() => {
    const scene = SAILING_GAME.scene, own = scene.updateCamera.bind(scene);
    scene.updateCamera = (s, ...rest) => {
      own(s, ...rest);
      const a = scene.P.axes(s.theta), camera = scene.camera;
      camera.position.set(s.x - a.fx * 1.5 - a.rx * 2, (s.heave || 0) + 4, -(s.y - a.fy * 1.5 - a.ry * 2));
      // Looking below the boat puts her in the upper half, clear of the dock.
      camera.lookAt(s.x, (s.heave || 0) - 1.2, -s.y);
      camera.updateMatrixWorld();
    };
  });
  await page.waitForTimeout(1500);
  const click = async what => { const [x, y] = await spotOnScreen(page, what); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); };
  // A drag that starts on him picks nobody.
  const [x, y] = await spotOnScreen(page, { person: 1 });
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 90, y, { steps: 6 }); await page.mouse.up();
  expect(await page.evaluate(() => !!SAILING_GAME.scene.hull.getObjectByName('guest-spots'))).toBe(false);
  await page.waitForTimeout(1500);
  await click({ person: 1 });
  await page.waitForFunction(() => SAILING_GAME.scene.hull.getObjectByName('guest-spots'));
  await click({ spot: 3 });
  await page.waitForFunction(() => SAILING_GAME.state.seats === '0.3');
  expect(errors).toEqual([]);
});
