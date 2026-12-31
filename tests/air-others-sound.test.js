'use strict';

// Another player's helicopter or seaplane is heard where it is, as another's
// boat is: the nearer louder, from the side it lies on, and nothing from far off
// or once it has gone.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] } });
const PORT = 34163;
let frontend;
test.beforeAll(async () => { frontend = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: String(PORT) } }); await once(frontend.stdout, 'data'); });
test.afterAll(() => frontend.kill());

test('the others who fly are heard by their distance and side, and fall silent when gone', async ({ page }) => {
  test.setTimeout(90000);
  const errors = []; page.on('pageerror', error => errors.push(error.stack));
  await page.addInitScript(() => localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: { speed: 3, direction: 250, waveHeight: .1, chop: .1, gusts: 0 },
    personal: { quality: 'low', difficulty: 'easy', volume: .5 } })));
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.locator('#startButton:enabled').waitFor();
  await page.click('#startButton', { force: true });
  await page.waitForFunction(() => SAILING_GAME.state.time > .2 && SAILING_GAME.audio?.ctx);
  const heard = await page.evaluate(async () => {
    const G = SAILING_GAME, A = TackAirMode, scene = G.scene, cam = scene.camera;
    // The others, as fleet.js holds them: a helicopter 30 m to the camera's
    // right, a seaplane 200 m ahead, both with their engines running.
    const right = { x: cam.matrixWorld.elements[0], z: cam.matrixWorld.elements[2] }, ahead = new scene.camera.position.constructor();
    cam.getWorldDirection(ahead);
    const at = (dx, dz, h) => [cam.position.x + dx, -(cam.position.z + dz), h];
    const word = (id, p, spin) => ({ id, p: [...p, 1, 0, 0, 0, spin] });
    const heli = word('libel', at(right.x * 30, right.z * 30, 20), 54), plane = word('terne', at(ahead.x * 200, ahead.z * 200, 60), 2400);
    const fleet = { inWorld: true, id: 'me', boats: new Map([['me', {}], ['h', { air: heli, boatId: 'rib' }], ['p', { air: plane, boatId: 'laser' }]]) };
    const run = async n => { for (let i = 0; i < n; i++) { A.others(scene, fleet, 1 / 60); await new Promise(r => requestAnimationFrame(r)); } };
    await run(30);
    const both = A.heard.map(h => ({ ...h }));
    // Far off: past the reach of an engine in the air (600 m).
    fleet.boats.get('h').air = word('libel', at(right.x * 900, right.z * 900, 20), 54);
    await run(30);
    const far = A.heard.map(h => h.id);
    fleet.boats.clear();
    await run(5);
    return { both, far, gone: A.heard.length };
  });
  const h = heard.both.find(x => x.id === 'h'), p = heard.both.find(x => x.id === 'p');
  expect(h && p, JSON.stringify(heard.both)).toBeTruthy();
  expect(h.level).toBeGreaterThan(p.level * 3);
  expect(h.side).toBeGreaterThan(.4);
  expect(Math.abs(p.side)).toBeLessThan(.2);
  expect(p.level).toBeGreaterThan(0);
  expect(heard.far).toEqual(['p']);
  expect(heard.gone).toBe(0);
  expect(errors).toEqual([]);
});
