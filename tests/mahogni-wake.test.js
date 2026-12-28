'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const scope = { TackCraftKit: { clamp, mix, smooth } };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/fast-water.js'), 'utf8'), scope);
const FastWater = scope.TackFastWater, P = sim.physics, KNOT = .514444, deg = Math.atan;

// The foam she lays on the sea after running straight east at a steady speed:
// every band as points astern of her middle (x forward, z to starboard).
function laid(knots) {
  const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false };
  const s = sim.createBoat('mahogni', { x: 0, y: -13000, theta: 0, vx: knots * KNOT }, calm);
  const m = P.configFor(s), stern = m.hullSections[0][0], stem = m.hullSections.at(-1)[0];
  s.motor = { wetArea: 3, wetLength: 4.5, engines: [0, 1].map(() => ({ thrust: 3000, rpm: 4500, gear: 1, wet: 1 })) };
  const view = { P, model: m, halfBeamAt: () => m.beam / 2 }, water = new FastWater(view);
  let bands = [];
  const map = { drift: { x: 0, z: 0 }, band: rows => bands.push(rows) };
  for (let i = 0; i < 90; i++) { s.time = i / 30; s.x = s.vx * s.time; bands = []; water.lay(map, view, s, {}, 1 / 30); }
  const points = bands.flatMap(rows => rows.filter(r => r.amount[0] > .05).map(r => ({ x: (r.a.x + r.b.x) / 2 - s.x, z: (r.a.z + r.b.z) / 2 + s.y })));
  return { points, quarter: stern + .25 * (stem - stern), stern };
}

test('the wake angle is Kelvin\'s at low speed and closes in as she planes', () => {
  assert.ok(Math.abs(deg(FastWater.wakeSlope(2, 7.1)) * 180 / Math.PI - 19.47) < .05);
  const slow = FastWater.wakeSlope(20 * KNOT, 7.1), fast = FastWater.wakeSlope(40 * KNOT, 7.1);
  assert.ok(slow > 1.8 * fast && fast > Math.tan(3 * Math.PI / 180), `${slow} ${fast}`);
});

test('the outer white of the V8 starts at her aft quarter and spreads astern', () => {
  for (const knots of [20, 40]) {
    const { points, quarter } = laid(knots);
    const outer = points.filter(p => Math.abs(p.z) > .9);
    assert.ok(outer.length > 6, 'no outer foam at ' + knots);
    assert.ok(Math.max(...outer.map(p => p.x)) <= quarter + .01, 'starts at ' + Math.max(...outer.map(p => p.x)));
    const widest = x => Math.max(...points.filter(p => p.x < x && p.x > x - 3).map(p => Math.abs(p.z)));
    assert.ok(widest(-20) > widest(-6) + .6, `${knots} kn: ${widest(-6)} then ${widest(-20)}`);
  }
});
