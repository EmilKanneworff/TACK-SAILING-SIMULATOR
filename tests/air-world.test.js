'use strict';
// The flight world read from the game's own map: houses stand where the game
// draws them. A harbour's houses are measured from its middle; a village's are
// on the map.
const test = require('node:test'), assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');

function load() {
  const ctx = { console, Math, Date, addEventListener() {}, document: { getElementById: () => null } };
  ctx.globalThis = ctx;
  ctx.TackSimulation = { physics: { waveHeightAt: () => 0, waveAt: () => ({ height: 0, dx: 0, dy: 0, waterVx: 0, waterVy: 0, waterVz: 0 }),
    windAt: () => ({ vx: 0, vy: 0 }) } };
  ctx.SailingWorld = { heightAt: () => 1 };
  // A shed of 20 by 10 m at the harbour's middle, which is at (100, 50) on the map,
  // and a house of 10 by 10 m in a village at (-500, -500).
  ctx.SeaChart = { ports: [{ cx: 100, cy: 50, buildings: [[1, 0, 0, 40, 0, 0, 0, 20, 10]], town: [] }] };
  ctx.IslandTowns = [{ houses: [[2, 0, 0, 40, 0, -500, -500, 10, 10]] }];
  vm.createContext(ctx);
  for (const f of ['simulation/air.js', 'air-mode.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', f), 'utf8'), ctx, { filename: f });
  return ctx.TackAirMode.worldFor({}, {});
}

test('a harbour house stands at the harbour middle plus its own place', () => {
  const w = load();
  assert.equal(w.obstacles(100, 50, 3), 'ramte et hus');
  assert.equal(w.obstacles(108, 53, 3), 'ramte et hus');
  assert.equal(w.obstacles(0, 0, 3), null, 'nothing where the house would be without the harbour middle');
  assert.equal(w.obstacles(100, 50, 30), null, 'clear above the roof');
});

test('a village house stands where the map says', () => {
  const w = load();
  assert.equal(w.obstacles(-500, -500, 3), 'ramte et hus');
  assert.equal(w.obstacles(-480, -500, 3), null);
});
