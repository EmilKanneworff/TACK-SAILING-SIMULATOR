'use strict';

// A control on the start screen or in the game, by its selector.
async function introOption(page, selector) {
  return page.locator(selector);
}

// A boat is chosen in the boat picker on B, the weather on V, also before start.
async function pressGameKey(page, key) {
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press(key);
}
async function chooseBoat(page, id) {
  if (await page.locator('#boatPicker').isHidden()) await pressGameKey(page, 'KeyB');
  await page.locator('#boatPicker [data-boat="' + id + '"]').click();
}
async function openWeather(page) {
  await pressGameKey(page, 'KeyV');
}

async function dragMap(page, widthDelta, heightDelta) {
  await page.locator('#courseCard').hover();
  const handle = page.locator('#mapResize');
  await handle.waitFor({ state: 'visible' });
  const box = await handle.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - widthDelta, y + heightDelta, { steps: 6 });
  await page.mouse.up();
}

// The sail menu, by the button at the sheet. It has a dial for each sail.
const sailMenu = page => page.locator('body.sail-menu-open').count();
const sailDial = (page, type) => page.locator('#gearDials [data-dial=sail-'+type+']');
async function openSails(page) {
  if (!await sailMenu(page)) await page.locator('#sailPlanToggle').click();
}
async function closeSails(page) {
  if (await sailMenu(page)) await page.locator('#sailPlanToggle').click();
}

// Let the sheet trim a sail that is already up, by its picture there.
async function chooseSail(page, type) {
  await page.locator('[data-sheet-sail="'+type+'"]').click();
}

// One press sets the sail or takes it down, and the menu is put away again.
async function pressSail(page, type) {
  await openSails(page);
  if (type === 'main') await page.keyboard.press('Digit4');
  else await sailDial(page, type).click();
  await closeSails(page);
}

// A round dial in the dock opens a card with all that the thing can do.
async function openDial(page, name) {
  const dial = page.locator('#gearDials [data-dial="'+name+'"]');
  if (await dial.getAttribute('aria-expanded') !== 'true') await dial.click();
}

// Reefs by their number in the sail menu, and a smaller jib on the card behind
// Mere, the way a player does it.
async function chooseReef(page, level, field = 'reefSetting') {
  await openSails(page);
  if (field === 'reefSetting') {
    // Reb is one of 4, 5 and 6, and each press takes the next reef.
    const key = await page.evaluate(() => TackDialMenu.state().keys.find(k => k[1] === 'Reb' || k[1] === 'Kraft')[0]);
    for (let i = 0; i < 3 && await page.evaluate(() => +document.getElementById('reefSetting').value) !== level; i++) await page.keyboard.press('Digit'+key);
  }
  else {
    await page.locator('#gearDials [data-dial=more]').click();
    await page.locator('.part-card [data-act="'+field+'-'+level+'"]').click();
  }
  await page.keyboard.press('Escape');
}

module.exports = { introOption, chooseBoat, openWeather, dragMap, openSails, closeSails, sailDial, chooseSail, pressSail, openDial, chooseReef };
