#!/usr/bin/env node
// Cost of one picture in two or more running versions.
//   node scripts/maal-billede.cjs PORTS [wind m/s] [qualities] [boat] [rounds]
//   node scripts/maal-billede.cjs 5200,5201 7 balanced,high dinghy 6
// STED=x,y in the environment moves the boat from open sea to another place.
// The same still picture is drawn 24 times in a row and read once at the end. Measured
// frame by frame with pages by turns, the graphics chip changes its clock and one
// version can look three times as slow as another that costs the same.
'use strict';
const { chromium } = require('@playwright/test');
const [, , ports, wind = '7', qualities = 'balanced', boat = 'dinghy', rounds = '6'] = process.argv;
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
  for (const quality of qualities.split(',')) {
    const pages = [];
    for (const port of ports.split(',')) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
      page.on('pageerror', error => console.log(port, 'ERROR', error.message));
      await page.addInitScript(([quality, wind]) => localStorage.setItem('fri-vind.settings.v3', JSON.stringify({
        weather: { direction: 250, gusts: .2, speed: +wind, waveHeight: wind > 10 ? 1.2 : .3, chop: .3, clouds: .3 }, personal: { quality, difficulty: 'easy', volume: 0 } })), [quality, wind]);
      await page.goto(`http://127.0.0.1:${port}/`); await page.waitForFunction(() => window.SAILING_GAME);
      await page.evaluate(id => { const pick = document.getElementById('introBoat'); pick.value = id; pick.onchange(); }, boat);
      await page.click('#startButton', { force: true }); await page.waitForTimeout(1500);
      await page.evaluate(place => { const s = SAILING_GAME.state; [s.x, s.y] = place; s.vx = 4 * Math.cos(s.theta); s.vy = 4 * Math.sin(s.theta); }, (process.env.STED || '-1500,-3500').split(',').map(Number));
      await page.waitForTimeout(9000);
      await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
      pages.push({ port, page, ms: [] });
    }
    for (let i = 0; i < +rounds; i++) for (const it of i % 2 ? [...pages].reverse() : pages) {
      await it.page.bringToFront(); await it.page.waitForTimeout(150);
      it.ms.push(await it.page.evaluate(() => {
        const { scene, camera, renderer } = SAILING_GAME.scene, gl = renderer.getContext(), pixel = new Uint8Array(4);
        const draw = () => { renderer.setRenderTarget(null); renderer.render(scene, camera); }, end = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        for (let i = 0; i < 8; i++) draw(); end();
        const from = performance.now(); for (let i = 0; i < 24; i++) draw(); end();
        return (performance.now() - from) / 24;
      }));
    }
    const least = it => Math.min(...it.ms);
    console.log(quality.padEnd(9), pages.map(it => `${it.port}: ${least(it).toFixed(2)} ms`).join('   '), `  last against first: ${((least(pages.at(-1)) / least(pages[0]) - 1) * 100).toFixed(0)} %`);
    for (const it of pages) await it.page.close();
  }
  await browser.close();
})().catch(error => { console.error(error.message); process.exit(1); });
