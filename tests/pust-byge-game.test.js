'use strict';

// In the game itself: the shaders with the squall and the puff build, the
// button sends a puff into the wind the boat feels, and the squall's cloud is
// set up in the sky under a heavy sky only.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34960 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function open(page, weather) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(w => localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: w, personal: { quality: 'low', difficulty: 'easy' } })), weather);
  await page.goto('http://127.0.0.1:' + PORT + '/');
  await page.click('#startButton');
  await page.waitForFunction(() => window.SAILING_GAME?.state?.time > 1, null, { timeout: 90000 });
  return errors;
}

test('the button sends a puff that the boat feels, with a short message', async ({ page }) => {
  test.setTimeout(180000);
  const errors = await open(page, { speed: 6, direction: 250, gusts: 0, clouds: .18, rain: 0 });
  await expect(page.locator('#sendPuff')).toBeVisible();
  await page.click('#sendPuff');
  await expect(page.locator('#toast')).toHaveText(/Pust på vej/);
  const felt = await page.evaluate(() => {
    const { env, state } = SAILING_GAME, lead = SailingWind.PUFF.lead, at = env.puff.time + lead;
    const c = SailingWind.puffCentre(env, at);
    return { with: SailPhysics.windAt(c.x, c.y, at, env).speed, without: SailPhysics.windAt(c.x, c.y, at, { ...env, puff: null }).speed, sky: SAILING_GAME.scene.sky.material.uniforms.squallSky.value.w };
  });
  expect(felt.with).toBeGreaterThan(felt.without * 1.6);
  expect(felt.sky).toBe(0);
  expect(errors).toEqual([]);
});

test('under a heavy sky with rain the squall stands in the sky', async ({ page }) => {
  test.setTimeout(180000);
  const errors = await open(page, { speed: 7, direction: 250, gusts: .2, clouds: 1, rain: .9 });
  await page.waitForTimeout(1500);
  const seen = await page.evaluate(() => {
    const { env, state, scene } = SAILING_GAME;
    return { strength: SailingWind.squallStrength(env), water: scene.waterUniforms.squallStrength.value, sky: scene.sky.material.uniforms.squallSky.value.toArray(), distance: SailingWind.squallAhead(state.x, state.y, state.time, env).distance };
  });
  expect(seen.strength).toBeGreaterThan(.9);
  expect(seen.water).toBeCloseTo(seen.strength, 5);
  expect(Math.abs(seen.sky[2] - seen.distance)).toBeLessThan(30);
  expect(errors).toEqual([]);
});

// What darkens the water is the wind the boat gets: squall and puff alike.
test('the water shader and the physics have the same squall and puff', async ({ page }) => {
  test.setTimeout(180000);
  const errors = await open(page, { speed: 7, direction: 250, gusts: .2, clouds: 1, rain: .9 });
  // A clock at which the front stands over the boat, and a puff beside her.
  await page.evaluate(() => {
    const { env, state } = SAILING_GAME;
    let t = state.time;
    while (SailingWind.squallAhead(state.x, state.y, t, env).here < .6) t += .5;
    state.time = t;
  });
  await page.click('#sendPuff');
  await page.waitForTimeout(3000);
  const result = await page.evaluate(() => {
    const { scene, env: settings, state } = SAILING_GAME, T = THREE, env = SailingSettings.live(settings, state);
    const u = scene.waterUniforms, time = u.time.value, c = SailingWind.puffCentre(env, time);
    const uniforms = { ...u, point: { value: new T.Vector2() } };
    const material = new T.ShaderMaterial({ uniforms, vertexShader: 'void main(){gl_Position=vec4(position,1.);}',
      fragmentShader: `uniform float time,windSpeed,windDirection,gustStrength;uniform vec2 point;
        ${SailingWind.shader}
        void main(){vec3 air=localWind(point);gl_FragColor=vec4(.5+air.x*air.z/48.,.5-air.y*air.z/48.,air.z/24.,1.);}` });
    const stage = new T.Scene(), quad = new T.Mesh(new T.PlaneGeometry(2, 2), material), camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const target = new T.WebGLRenderTarget(1, 1), renderer = scene.renderer, old = renderer.getRenderTarget(), pixel = new Uint8Array(4);
    stage.add(quad);
    const out = [[c.x, c.y], [c.x + 25, c.y], [state.x, state.y], [state.x - 300, state.y + 40]].map(([x, y]) => {
      uniforms.point.value.set(x, -y);
      renderer.setRenderTarget(target); renderer.render(stage, camera); renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
      const w = SailPhysics.windAt(x, y, time, env);
      return { squall: w.squall, puff: w.puff, off: Math.max(Math.abs((pixel[0] / 255 - .5) * 48 - w.vx), Math.abs((pixel[1] / 255 - .5) * 48 - w.vy), Math.abs(pixel[2] / 255 * 24 - w.speed)) };
    });
    renderer.setRenderTarget(old); target.dispose(); material.dispose(); quad.geometry.dispose();
    return out;
  });
  expect(Math.max(...result.map(r => r.squall))).toBeGreaterThan(.4);
  expect(result[0].puff).toBeGreaterThan(.9);
  for (const r of result) expect(r.off, JSON.stringify(r)).toBeLessThan(.2);
  expect(errors).toEqual([]);
});
