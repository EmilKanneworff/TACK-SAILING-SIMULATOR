// Computer boats in the game itself: the choice in the race menu, their
// worker, their place in the picture and the standings.
const { test, expect } = require('@playwright/test');
const { spawn } = require('node:child_process');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

let server;
const PORT = String(34720 + Number(process.env.TEST_PARALLEL_INDEX || 0));
test.beforeAll(async () => {
  server = spawn(process.execPath, ['server/static.js'], { env: { ...process.env, FRONTEND_PORT: PORT }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.once('error', reject); });
});
test.afterAll(() => server?.kill());

async function open(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.stack));
  await page.goto('http://127.0.0.1:' + PORT);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.waitForSelector('#introCourse:not([aria-disabled])');
  return errors;
}

test('a race alone starts with four computer boats, and they sail', async ({ page }) => {
  // The measuring of the boat and the countdown alone take most of a normal test.
  test.setTimeout(120000);
  const errors = await open(page);
  await page.click('#introCourse');
  await page.waitForFunction(() => TackRivalView.fleet?.boats.size === 4 && TackRivalView.info?.measured, null, { timeout: 60000 });
  const before = await page.evaluate(() => [...TackRivalView.fleet.boats.values()].map(s => [s.x, s.y]));
  await page.waitForFunction(() => SAILING_GAME.course.phase !== 'countdown', null, { timeout: 60000 });
  await page.waitForTimeout(8000);
  const after = await page.evaluate(() => ({ boats: [...TackRivalView.fleet.boats.values()].map(s => [s.x, s.y]),
    behind: SAILING_GAME.state.time - TackRivalView.info.time,
    drawn: [...TackRivalView.fleet.actors.values()].filter(a => a.boatRoot.visible).length + [...TackRivalView.fleet.silhouettes.values(), ...TackRivalView.fleet.lites.values()].filter(a => a.root.visible).length }));
  after.boats.forEach((at, i) => expect(Math.hypot(at[0] - before[i][0], at[1] - before[i][1])).toBeGreaterThan(5));
  expect(Math.abs(after.behind)).toBeLessThan(1);
  expect(after.drawn).toBe(4);
  // The player over the line: the others sail on.
  await page.evaluate(() => {
    const course = SAILING_GAME.course, update = course.update;
    course.update = function () { this.update = update; this.finished = true; this.phase = 'finished'; return [{ type: 'finish' }]; };
  });
  await page.waitForSelector('#finish:not([hidden])');
  const then = await page.evaluate(() => TackRivalView.info.time);
  await page.waitForFunction(then => TackRivalView.info.time > then + 3, then, { timeout: 60000 });
  // Leaving the race takes them away.
  await page.evaluate(() => document.querySelector('#finishFree').click());
  await page.waitForFunction(() => !TackRivalView.fleet);
  expect(errors).toEqual([]);
});

test('none, four or eight boats can be chosen in the race menu', async ({ page }) => {
  const errors = await open(page);
  for (const count of [0, 8, 4]) {
    await page.evaluate(count => {
      const select = document.getElementById('rivalCount');
      select.value = String(count); select.onchange();
    }, count);
    await page.evaluate(() => SAILING_GAME.course.mode === 'course' ? document.getElementById('restartButton').click() : document.getElementById('introCourse').click());
    // The worker takes a moment on a busy computer.
    if (count) await page.waitForFunction(count => TackRivalView.fleet?.boats.size === count, count, { timeout: 60000 });
    else expect(await page.evaluate(() => TackRivalView.fleet)).toBeNull();
  }
  await page.reload();
  await page.waitForFunction(() => window.TackRivalView);
  expect(await page.evaluate(() => [TackRivalView.choice.count, document.getElementById('rivalCount').value])).toEqual([4, '4']);
  expect(errors).toEqual([]);
});
