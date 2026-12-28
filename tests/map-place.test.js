// The small chart can be dragged by its grip anywhere on the screen and folded
// away to a tab. Place and fold are kept, and it never leaves the window.
const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url'); const path = require('node:path');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });

const url = () => process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;
async function sail(page) {
  await page.goto(url());
  await page.waitForFunction(() => window.SAILING_GAME && !document.getElementById('startButton').disabled);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .2);
}
async function drag(page, dx, dy) {
  const g = await page.locator('#mapGrip').boundingBox(), x = g.x + g.width / 2, y = g.y + g.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up();
}
const inside = async (page, width, height) => {
  const b = await page.locator('#courseCard').boundingBox();
  expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(width + .5); expect(b.y + b.height).toBeLessThanOrEqual(height + .5);
  return b;
};

test('the chart is dragged by its grip, folded, kept between visits and held on screen', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await sail(page);
  const card = page.locator('#courseCard'), start = await card.boundingBox();

  // The chart's own drag still pans the sea and does not move the card.
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2); await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2 - 40, start.y + start.height / 2 + 20, { steps: 4 }); await page.mouse.up();
  expect(await card.boundingBox()).toEqual(start);
  expect(await page.evaluate(() => SAILING_GAME.map.mode)).toBe('manual');

  await drag(page, -2000, 2000);
  let box = await inside(page, 1280, 720);
  expect(box.x).toBeCloseTo(0, 0); expect(box.y + box.height).toBeCloseTo(720, 0);
  expect(box.height).toBeCloseTo(start.height, 0);

  // On the left half the size handle is bottom right and grows the chart rightwards.
  await drag(page, 300, -300);
  box = await card.boundingBox();
  await card.hover();
  const h = await page.locator('#mapResize').boundingBox();
  expect(h.x + h.width).toBeCloseTo(box.x + box.width, 0);
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down();
  await page.mouse.move(h.x + h.width / 2 + 60, h.y + h.height / 2, { steps: 4 }); await page.mouse.up();
  await expect.poll(async () => (await card.boundingBox()).width).toBeCloseTo(box.width + 60, 0);
  expect((await card.boundingBox()).x).toBeCloseTo(box.x, 0);

  const placed = await card.boundingBox();
  await page.click('#mapFold');
  await expect(page.locator('#map')).toBeHidden();
  await expect(page.locator('#mapFold')).toHaveText('Kort');
  expect((await card.boundingBox()).width).toBeLessThan(110);
  // The keys stay with the boat after a click.
  expect(await page.evaluate(() => document.activeElement.id)).toBe('sea');
  const folded = await inside(page, 1280, 720);

  await page.reload(); await page.click('#startButton');
  await expect(page.locator('#map')).toBeHidden();
  await expect.poll(async () => (await card.boundingBox()).x).toBeCloseTo(folded.x, 0);
  expect((await card.boundingBox()).y).toBeCloseTo(folded.y, 0);
  await page.click('#mapFold');
  await expect(page.locator('#map')).toBeVisible();
  box = await card.boundingBox();
  for (const key of ['x', 'y', 'width', 'height']) expect(box[key], key).toBeCloseTo(placed[key], 0);

  // A phone: inside the window, clear of the bar, the buttons and each other.
  await drag(page, 2000, 2000);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => {
    const a = document.getElementById('courseCard').getBoundingClientRect();
    if (a.left < 0 || a.top < 0 || a.right > innerWidth + .5 || a.bottom > innerHeight + .5) return ['outside'];
    return [...document.querySelectorAll('#sailingDock,#slimDock,.key-line,#hud .tools button')].filter(e => {
      const b = e.getBoundingClientRect();
      return b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    }).map(e => e.id || e.className);
  })).toEqual([]);
  expect(errors).toEqual([]);
});

test('an untouched chart keeps the corner, also after folding and resizing', async ({ page }) => {
  await sail(page);
  const card = page.locator('#courseCard'), start = await card.boundingBox();
  await page.click('#mapFold');
  const tab = await card.boundingBox();
  expect(tab.x + tab.width).toBeCloseTo(start.x + start.width, 0); expect(tab.y).toBeCloseTo(start.y, 0);
  await page.click('#mapFold');
  expect(await card.boundingBox()).toEqual(start);
  await page.setViewportSize({ width: 390, height: 844 });
  await inside(page, 390, 844);
  expect(await card.getAttribute('style') || '').not.toContain('top');
});

test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('a finger on the grip moves the chart and a tap folds it', async ({ page }) => {
    await sail(page);
    const card = page.locator('#courseCard'), start = await card.boundingBox();
    const g = await page.locator('#mapGrip').boundingBox(), x = g.x + g.width / 2, y = g.y + g.height / 2;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await touch('touchStart', [{ x, y }]);
    for (let i = 1; i <= 6; i++) await touch('touchMove', [{ x: x - 20 * i, y: y + 40 * i }]);
    await touch('touchEnd', []);
    const box = await inside(page, 390, 844);
    expect(box.y).toBeCloseTo(start.y + 240, -1); expect(box.x).toBeLessThan(start.x - 60);
    await page.tap('#mapFold');
    await expect(page.locator('#map')).toBeHidden();
    await page.tap('#mapFold');
    await expect(page.locator('#map')).toBeVisible();
    await page.tap('#expandChart');
    await inside(page, 390, 844);
    await page.tap('#expandChart');
    await expect.poll(async () => (await card.boundingBox()).y).toBeCloseTo(box.y, 0);
  });
});
