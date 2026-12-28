// The owner asked for deep engines that do not whine or scream at full revs
// (28 December): every motor craft, with her propeller, water and wind.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(35200 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

// Full revs and full speed of each craft, and the most that may lie above
// 2 kHz there, as a share of all that is heard.
const BOATS = { rib: [6200, 25, .02], gummi: [5500, 8, .02], jetski: [8000, 27, .03], mahogni: [4700, 22, .01], ferry: [2500, 5, .01], pickup: [3200, 14, .08] };

test('no engine screams at full revs, and Mahogni V8 still fires at rpm / 15', async ({ page }) => {
  test.setTimeout(400000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + PORT, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.SAILING_GAME, null, { timeout: 200000 });
  const heard = await page.evaluate(async BOATS => {
    window.requestAnimationFrame = () => 0;
    const boot = new OfflineAudioContext(1, 1, 22050);
    for (const kind of ['riva', 'v8', 'rib', 'jet', 'twin', 'six']) await TackEngineVoice.recorded(boot, kind);
    await TackSoundBank.loadAll(boot, TackSoundBank.names);
    // The power in each step of the frequency row, over one second and a half.
    const spectrum = d => {
      const n = 65536, re = new Float64Array(n), im = new Float64Array(n);
      for (let i = 0; i < n; i++) re[i] = d[i] * (.5 - .5 * Math.cos(2 * Math.PI * i / n));
      for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j |= bit; if (i < j) [re[i], re[j]] = [re[j], re[i]]; }
      for (let len = 2; len <= n; len <<= 1) for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
        const w = -2 * Math.PI * k / len, c = Math.cos(w), s = Math.sin(w), a = i + k, b = a + len / 2, x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
      return Float64Array.from({ length: n / 2 }, (_, i) => re[i] * re[i] + im[i] * im[i]);
    };
    const listen = async (boat, rpm, speed) => {
      const rate = 44100, ctx = new OfflineAudioContext(1, rate * 3, rate), noise = ctx.createBufferSource();
      noise.buffer = ctx.createBuffer(1, rate * 3, rate); let seed = 1; const x = noise.buffer.getChannelData(0);
      for (let i = 0; i < x.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; x[i] = (seed >>> 0) / 2147483648 - 1; }
      noise.loop = true; noise.start();
      const full = rpm > 2000 ? 1 : 0, engine = () => ({ rpm, shown: rpm, gear: full, load: full, wet: 1, under: 1, exhaust: 1, thrust: full * 5000 });
      const state = t => ({ boatId: boat, time: t, x: 0, y: 0, theta: 0, vx: speed, vy: 0, sheet: 0, wind: { aws: Math.max(4, speed) }, motor: { slam: 0, wetArea: 6, horn: 0, shaft: full, throttle: full, thrust: full * 9000, ramp: 0, engines: [engine(), engine()], diesels: boat === 'ferry' ? [engine(), engine()] : undefined } });
      const ferry = boat === 'ferry', pickup = boat === 'pickup';
      const voice = pickup ? TackPickupAudio.create(ctx, ctx.destination) : (ferry ? TackFerryAudio : TackOutboardAudio).create(ctx, ctx.destination);
      const wind = TackSailAudio.create(ctx, ctx.destination, { noise });
      for (let t = .01; t < 3; t += .05) ctx.suspend(t).then(() => {
        if (pickup) voice.update({ x: 0, y: -13000, theta: 0, speed, rpm, load: full }, 1);
        else { voice.update(state(t), 1); wind.update(state(t), 1); }
        ctx.resume();
      });
      const d = (await ctx.startRendering()).getChannelData(0).slice(rate);
      const p = spectrum(d), hz = rate / 65536; let all = 0, high = 0;
      p.forEach((v, i) => { if (i * hz > 20) { all += v; if (i * hz > 2000) high += v; } });
      // The strongest tone near the firing tone of a V8.
      let at = 0, best = 0; const fire = rpm / 15;
      for (let i = Math.ceil(fire * .85 / hz); i * hz < fire * 1.15; i++) if (p[i] > best) { best = p[i]; at = i * hz; }
      return { high: high / all, fire: at / fire };
    };
    const out = {};
    for (const [boat, [rpm, speed]] of Object.entries(BOATS)) out[boat] = await listen(boat, rpm, speed);
    out.idle = await listen('mahogni', 650, 0); out.half = await listen('mahogni', 2400, 8);
    return out;
  }, BOATS);
  console.log(Object.entries(heard).map(([k, v]) => k + ' ' + (100 * v.high).toFixed(2) + ' % ' + v.fire.toFixed(3)).join(', '));
  for (const [boat, [, , most]] of Object.entries(BOATS)) expect(heard[boat].high, boat + ' above 2 kHz').toBeLessThan(most);
  for (const v of [heard.idle, heard.half, heard.mahogni]) expect(Math.abs(v.fire - 1)).toBeLessThan(.02);
  expect(errors).toEqual([]);
});

test('the gear goes in with a heavy, low clunk, not the same ahead, astern and out', async ({ page }) => {
  test.setTimeout(400000);
  await page.goto('http://127.0.0.1:' + PORT, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.TackPropAudio, null, { timeout: 200000 });
  const heard = await page.evaluate(() => ['metal', 'stern', 'deep'].map(kind => Object.fromEntries(['ahead', 'astern', 'out'].map(way => {
    const x = TackPropAudio.clunk(new OfflineAudioContext(1, 1, 22050), kind, way).getChannelData(0);
    // How much of it is left above some 2 kHz, and when it is at its hardest.
    let low = 0, all = 0, high = 0, at = 0;
    for (let i = 0; i < x.length; i++) { low += .43 * (x[i] - low); all += x[i] * x[i]; high += (x[i] - low) ** 2; if (Math.abs(x[i]) > Math.abs(x[at])) at = i; }
    // When nine tenths of it has been heard.
    let sum = 0, long = 0; while (sum < .9 * all) { sum += x[long] ** 2; long++; }
    return [way, { high: high / all, at: at / 22050, long: long / 22050 }];
  }))));
  for (const ways of heard) {
    for (const way of Object.values(ways)) expect(way.high).toBeLessThan(.05);
    // As slow as a real one: it swells to its blow and rings on.
    for (const way of [ways.ahead, ways.astern]) { expect(way.at).toBeGreaterThan(.03); expect(way.long).toBeGreaterThan(.12); expect(way.long).toBeLessThan(.5); }
    // Astern the dogs skip before they catch.
    expect(ways.astern.at).toBeGreaterThan(ways.ahead.at + .05);
  }
});
