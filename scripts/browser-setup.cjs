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

module.exports = { introOption, dragMap, openSails, chooseSail, operateExtraSail };
