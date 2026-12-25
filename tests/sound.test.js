// What is heard on board: engines at the revs on the panel, and files only when a boat needs them.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34400 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function aboard(page, boat) {
  page.errors = []; page.files = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('request', r => { const at = r.url().indexOf('/assets/sound/'); if (at > 0) page.files.push(r.url().slice(at + 14)); });
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(id => { const pick = document.getElementById('introBoat'); pick.value = id; pick.onchange(); }, boat);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > 1);
}

test('nobody fetches the sound of an engine she has not got', async ({ page }) => {
  await aboard(page, 'dinghy');
  await page.waitForTimeout(3000);
  expect(page.files.filter(f => /^(v8|rib|six|four|jet)-/.test(f))).toEqual([]);
  expect(page.errors).toEqual([]);
});

test('the ferry fires at the revs on her panel, each diesel by itself', async ({ page }) => {
  await aboard(page, 'ferry');
  await expect.poll(() => page.files.filter(f => /^six-/.test(f)).length).toBe(4);
  expect(page.files.filter(f => /^(v8|rib)-/.test(f))).toEqual([]);
  const heard = await page.evaluate(async () => {
    await TackEngineVoice.recorded(new OfflineAudioContext(1, 1, 22050), 'six');
    const out = [];
    // One diesel is stopped while the other is listened to.
    for (const rpm of [650, 1530, 2500]) for (const side of [0, 1]) {
      const rate = 22050, ctx = new OfflineAudioContext(1, rate * 5, rate), voice = TackFerryAudio.create(ctx, ctx.destination);
      const state = t => ({ boatId: 'ferry', time: t, motor: { shaft: 0, throttle: 0, thrust: 0, ramp: 0, horn: 0, diesels: [0, 1].map(i => ({ shown: i === side ? rpm : 0, load: .4 })) } });
      for (let t = .01; t < 5; t += .1) ctx.suspend(t).then(() => { voice.update(state(t), 1); ctx.resume(); });
      // The strongest tone near the firing tone, revs / 20 for a four-stroke six.
      const d = (await ctx.startRendering()).getChannelData(0).slice(rate), fire = rpm / 20; let best = 0, at = 0;
      for (let f = fire * .9; f < fire * 1.1; f += fire / 1000) { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const q = 2 * Math.PI * f * i / rate, w = .5 - .5 * Math.cos(2 * Math.PI * i / d.length); a += w * d[i] * Math.cos(q); b += w * d[i] * Math.sin(q); } const p = Math.hypot(a, b); if (p > best) { best = p; at = f; } }
      out.push(at / fire);
    }
    return out;
  });
  for (const ratio of heard) expect(Math.abs(ratio - 1)).toBeLessThan(.005);
  // The panel shows what the engines run at, at rest and on the way up.
  const panel = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => { const d = SAILING_GAME.state.motor.diesels; done({ mean: (d[0].shown + d[1].shown) / 2, text: +document.getElementById('bridgeRevs').textContent.replace(/\D/g, '') }); }))));
  const idle = await panel(); expect(idle.mean).toBeGreaterThan(620); expect(idle.mean).toBeLessThan(680); expect(Math.abs(idle.text - idle.mean)).toBeLessThan(60);
  await page.keyboard.down('KeyW'); await page.waitForFunction(() => SAILING_GAME.state.motor.diesels[0].shown > 1500, null, { timeout: 40000 });
  const more = await panel(); expect(Math.abs(more.text - more.mean)).toBeLessThan(200); await page.keyboard.up('KeyW');
  expect(page.errors).toEqual([]);
});
