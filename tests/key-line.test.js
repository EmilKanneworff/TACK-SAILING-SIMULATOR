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
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="rib"]').click(); });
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
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="yacht"]').click(); });
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .2);
  for (let i = 0; i < 3 && !(await page.evaluate(() => document.body.classList.contains('dock-slim'))); i++) {
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  }
  await expect.poll(() => page.evaluate(() => document.querySelector('.key-line').textContent.length)).toBeGreaterThan(0);
  const keys = await page.evaluate(() => [...document.querySelectorAll('.key-line .key-chip kbd')].map(k => k.textContent));
  // Only the boat's extra functions: the basic keys and the menus' keys are not listed.
  // 4 and 6 are the hand on the boom, which has no dial.
  expect(keys).toEqual(['4', '6', 'F', 'G', 'H', 'M', 'R']);
  expect(await page.locator('.key-line button').count()).toBe(0);
});

test('the ferry has her own functions on the line, and they can be pressed there', async ({ page }) => {
  await page.goto(url());
  await page.waitForFunction(() => window.SAILING_GAME && !document.getElementById('startButton').disabled);
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="ferry"]').click(); });
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .2);
  await page.locator('#dockToggle').click();
  const chips = page.locator('.key-line .key-chip');
  await expect(chips).toContainText(['Færgen', 'Havn', 'Motor', 'Nøglen', 'Bov', 'Bov', 'Brems', 'Lanterner', 'Projektør', 'Horn', 'Anker', 'Autopilot', 'Rampe', 'Trosser', 'Fendere']);
  // Nøglen starts and stops her engines, as on every boat with an engine.
  await expect(chips).toHaveCount(15);
  const fenders = chips.filter({ hasText: 'Fendere' });
  await expect(fenders).not.toHaveAttribute('data-on');
  await fenders.click();
  await expect(fenders).toHaveAttribute('data-on');
});

// Every dial has a key on it (owner, 29 Dec: "der er nogle funktioner som
// mangler keyboard shortcut"), and Å opens Detaljer.
test('every dial of the ferry shows its key, and the keys reach what they name', async ({ page }) => {
  await page.goto(url());
  await page.waitForFunction(() => window.SAILING_GAME && !document.getElementById('startButton').disabled);
  await page.evaluate(() => { document.querySelector('#boatPicker [data-boat="ferry"]').click(); });
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .2);
  const marks = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#gearDials .gear-dial')]
    .map(d => [d.dataset.dial, d.querySelector('kbd')?.textContent || ''])));
  await expect.poll(marks).toMatchObject({ ramp: 'F → 4', moor: 'F → 5', fenders: 'H → 6', anchor: 'R', details: 'Å' });
  expect(Object.values(await marks()).filter(k => !k)).toEqual([]);
  await page.keyboard.press('KeyH'); await page.keyboard.press('Digit6');
  await expect(page.locator('#gearDials [data-dial=fenders]')).toHaveAttribute('data-on');
  await page.keyboard.press('Escape');
  await page.keyboard.press('BracketLeft'); await expect(page.locator('#telemetryPanel')).toBeVisible();
  await page.keyboard.press('BracketLeft'); await expect(page.locator('#telemetryPanel')).toBeHidden();
});
