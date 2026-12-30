// Pictures a second with 0, 4 and 8 computer boats, on Lav and Høj, with the
// processor as it is and slowed four times. Waits for a quiet computer.
// Usage: node scripts/rivals-performance.cjs [out.json]
const { chromium } = require('@playwright/test');
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os');
const PORT = '34981', sleep = ms => new Promise(done => setTimeout(done, ms));
const quiet = async () => { while (os.loadavg()[0] >= 10) { console.log('venter, load', os.loadavg()[0].toFixed(1)); await sleep(30000); } return +os.loadavg()[0].toFixed(1); };

async function measure(browser, quality, slow, count) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ quality, count }) => {
    localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ personal: { quality, volume: 0 } }));
    localStorage.setItem('tack.rivals', JSON.stringify({ count, level: 'medium' }));
  }, { quality, count });
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForSelector('#introCourse:not([aria-disabled])', { timeout: 120000 });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  const load = await quiet();
  await page.click('#introCourse');
  await page.waitForFunction(count => !count || TackRivalView.fleet?.boats.size === count, count, { timeout: 120000 });
  // Behind the others, so that they are all in the picture.
  await page.evaluate(() => {
    const s = SAILING_GAME.state, m = SAILING_GAME.course.model;
    s.x -= m.axis.x * 22; s.y -= m.axis.y * 22; s.vx = s.vy = 0;
  });
  await sleep(10000);
  await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  await page.evaluate(() => {
    const scene = SAILING_GAME.scene, update = scene.update;
    window.pictures = [];
    scene.update = function (...args) { pictures.push(performance.now()); return update.apply(this, args); };
  });
  const before = await metrics(), from = Date.now();
  await sleep(20000);
  const after = await metrics(), seconds = (Date.now() - from) / 1000;
  const seen = await page.evaluate(() => ({ times: pictures, lag: TackRivalView.info ? SAILING_GAME.state.time - TackRivalView.info.time : 0,
    coarse: !!TackRivalView.info?.coarse, stepMs: TackRivalView.info?.cost ?? 0, full: TackRivalView.fleet?.full ?? 0, quality: SAILING_GAME.performanceBudget.tier }));
  await context.close();
  const gaps = seen.times.slice(1).map((t, i) => t - seen.times[i]).sort((a, b) => a - b);
  return { quality, slow, count, load, fps: +(gaps.length / (gaps.reduce((a, b) => a + b, 0) / 1000)).toFixed(1),
    ms95: +gaps[Math.floor(gaps.length * .95)].toFixed(1), busyMs: +((after.TaskDuration - before.TaskDuration) * 1000 / Math.max(1, seen.times.length)).toFixed(1),
    lag: +seen.lag.toFixed(2), coarse: seen.coarse, stepMs: +seen.stepMs.toFixed(2), full: seen.full, errors };
}

(async () => {
  const server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(done => server.stdout.once('data', done));
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal'] });
  const rows = [];
  try {
    for (const quality of ['low', 'high']) for (const slow of [1, 4]) for (const count of [0, 4, 8]) {
      const row = await measure(browser, quality, slow, count);
      rows.push(row);
      console.log(JSON.stringify(row));
      if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(rows, null, 1));
    }
  } finally { await browser.close(); server.kill(); }
})();
