'use strict';

async function introOption(page, selector) {
  const closedSetup = page.locator('#introSetup:not([open]) > summary');
  if (await closedSetup.count()) await closedSetup.click();
  return page.locator(selector);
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

async function openSails(page) {
  const closed = page.locator('#sailPlan:not([open]) > summary');
  if (await closed.count()) await closed.click();
}

// Let the sheet trim a sail that is already up.
async function chooseSail(page, name) {
  await openSails(page);
  await page.locator('[data-sail-choice="'+name+'"]').click();
}

// One press sets the sail or takes it down.
async function operateExtraSail(page, selector) {
  await openSails(page);
  await page.locator(selector).click();
}

// A round dial in the dock opens a card with all that the thing can do.
async function openDial(page, name) {
  const dial = page.locator('#gearDials [data-dial="'+name+'"]');
  if (await dial.getAttribute('aria-expanded') !== 'true') await dial.click();
}

// Reefs by their number in the sail menu, and a smaller jib on the card behind
// Mere, the way a player does it.
async function chooseReef(page, level, field = 'reefSetting') {
  if (!await page.locator('.sail-menu-open').count()) await page.locator('#gearDials [data-dial=reef]').click();
  if (field === 'reefSetting') await page.keyboard.press('Digit'+(level + 1));
  else {
    await page.locator('#gearDials [data-dial=more]').click();
    await page.locator('.part-card [data-act="'+field+'-'+level+'"]').click();
  }
  await page.keyboard.press('Escape');
}

module.exports = { introOption, dragMap, openSails, chooseSail, operateExtraSail, openDial, chooseReef };
