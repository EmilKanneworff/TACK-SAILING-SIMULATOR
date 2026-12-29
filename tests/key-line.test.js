// The readings of the narrow dock stand above the key line. A line that was
// written while something hid it measured nothing, and the readings then lay
// under the keys (the owner's picture, 28 Dec).
const { test, expect } = require('@playwright/test');
const { pathToFileURL } = require('node:url'); const path = require('node:path');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--enable-unsafe-swiftshader'] } });
const url = () => process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;

test('the readings stay clear of the keys, also when the line was hidden as it was written', async ({ page }) => {
  await page.goto(url());
  await page.waitForFunction(() => window.SAILING_GAME && !document.getElementById('startButton').disabled);
  await page.evaluate(() => { const pick = document.getElementById('introBoat'); pick.value = 'rib'; pick.onchange(); });
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .2);
  await page.addStyleTag({ content: '.hide-keys .key-line{display:none!important}' });
  await page.evaluate(() => document.body.classList.add('hide-keys'));
  for (let i = 0; i < 3 && !(await page.evaluate(() => document.body.classList.contains('dock-slim'))); i++) {
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  }
  await expect.poll(() => page.evaluate(() => document.querySelector('.key-line').textContent.length)).toBeGreaterThan(0);
  await page.evaluate(() => document.body.classList.remove('hide-keys'));
  await expect.poll(() => page.evaluate(() => {
    const dock = document.getElementById('slimDock').getBoundingClientRect(), keys = document.querySelector('.key-line').getBoundingClientRect();
    return keys.height > 0 && dock.height > 0 && dock.bottom <= keys.top;
  })).toBe(true);
});

// The keys that open more, such as Trim and Reb, always stand on the short line
// (owner, 28 Dec: "de vigtigeste funktioner som åbner underfunktioner altid være fremme").
test('the keys that open more always stand on the short line', async ({ page }) => {
  await page.goto(url());
  await page.waitForFunction(() => window.SAILING_GAME && !document.getElementById('startButton').disabled);
  await page.evaluate(() => { const pick = document.getElementById('introBoat'); pick.value = 'yacht'; pick.onchange(); });
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .2);
  for (let i = 0; i < 3 && !(await page.evaluate(() => document.body.classList.contains('dock-slim'))); i++) {
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  }
  await expect.poll(() => page.evaluate(() => document.querySelector('.key-line').textContent.length)).toBeGreaterThan(0);
  const keys = await page.evaluate(() => [...document.querySelectorAll('.key-line .key-chip kbd')].map(k => k.textContent));
  for (const key of ['G', 'F', 'M', 'H']) expect(keys).toContain(key);
  expect(await page.locator('.key-line .key-more').count()).toBe(1);
});
