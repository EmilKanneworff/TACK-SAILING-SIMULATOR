'use strict';
// The mirrored picture of a boat has no holes. Seen low from beside her, with a
// wall behind her as a quay is, every pixel that shows something without the
// lid in her bilge must still show something with it. A hole there is filled
// with sky, and a boat at rest then seems to hover over her own reflection.
const { test, expect } = require('@playwright/test');
const { resolve } = require('node:path');
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');

test.use({
  launchOptions: {
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--enable-unsafe-swiftshader']
  }
});
const game = process.env.TACK_URL || pathToFileURL(resolve('index.html')).href;
// Every boat in the menu, so a new one is tried without a word here.
const boats = [...new Set([...readFileSync(resolve('index.html'), 'utf8').matchAll(/data-boat="([a-z0-9]+)"/g)].map(found => found[1]))];

for (const boat of boats) {
  test(`${boat}: her mirrored picture has no holes`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ weather: { speed: 3, waveHeight: .05, chop: 0, gusts: 0 }, personal: { quality: 'high', volume: 0 } })));
    await page.goto(game);
    await page.waitForFunction(() => window.SAILING_GAME);
    await page.evaluate(id => document.querySelector(`#boatPicker [data-boat="${id}"]`).click(), boat);
    await page.click('#startButton', { force: true });
    await page.waitForFunction(() => SAILING_GAME.state.time > 1, null, { timeout: 120000 });
    const seen = await page.evaluate(() => {
      window.requestAnimationFrame = () => 0;
      const { scene, state: s, env } = SAILING_GAME, water = scene.hullWater, { camera, renderer } = scene, T = THREE;
      const far = Math.max(8, scene.model.length), side = { x: Math.sin(s.theta), y: -Math.cos(s.theta) };
      const wall = new T.Mesh(new T.PlaneGeometry(far * 6, 12), new T.MeshBasicMaterial({ color: '#808080', side: T.DoubleSide }));
      wall.position.set(s.x - side.x * far * .7, 5, -(s.y - side.y * far * .7));
      wall.rotation.y = s.theta; wall.layers.set(SailingHullWater.reflectLayer); scene.scene.add(wall);
      camera.position.set(s.x + side.x * far, .9, -(s.y + side.y * far)); camera.up.set(0, 1, 0);
      camera.lookAt(s.x, .35, -s.y); camera.updateMatrixWorld();
      const lids = [];
      scene.scene.traverse(node => { if (node.name === 'mirror-lid') lids.push(node); });
      const picture = shown => {
        lids.forEach(lid => lid.visible = shown);
        water.lastReflection = -1e9;
        water.reflect(s, env);
        const { width, height } = water.target, pixels = new Uint8Array(width * height * 4);
        renderer.readRenderTargetPixels(water.target, 0, 0, width, height, pixels);
        return pixels;
      };
      const open = picture(false), lidded = picture(true);
      let drawn = 0, holes = 0;
      for (let i = 3; i < open.length; i += 4) {
        if (open[i] > 250) drawn++;
        if (open[i] > 250 && lidded[i] < 128) holes++;
      }
      return { drawn, holes, lids: lids.length };
    });
    expect(seen.drawn).toBeGreaterThan(2000);
    expect(seen.holes, JSON.stringify(seen)).toBe(0);
  });
}
