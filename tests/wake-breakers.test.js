'use strict';
// Step 3 of the 12-hour order: a boat's waves break on the shore and against a
// quay. The field already spends them on a shoal and throws them back from a
// wall; this asks where they would show white, the same for every boat.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();
const { BoatWater, STEP } = sim.boatWater;
const G = 9.81;

function field(depth = null) { const water = new BoatWater({ depth }); water.centre(0, 0); return water; }
// A packet of waves 6 m long and `height` high at the crest, running toward +x.
function packet(water, height = .1, length = 6, centre = -5, width = 6) {
  const f = water.own, n = water.size, k = 2 * Math.PI / length, omega = Math.sqrt(G * k * Math.tanh(k * 60));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + water.i0) * water.cell, y = (j + water.j0) * water.cell, env = s => height * Math.exp(-(((s - centre) / width) ** 2) - ((y / 30) ** 2));
    f.eta[j * n + i] = env(x) * Math.cos(k * (x - centre));
    f.old[j * n + i] = env(x + omega / k * STEP / 2) * Math.cos(k * (x - centre) + omega * STEP);
  }
  f.live = [0, 0, n - 1, n - 1];
}
// Every place that broke while the packet ran for `seconds`.
function broke(water, seconds = 14) {
  const all = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) { water.run(water.own, STEP); if (i % 4 === 0) all.push(...water.breakers(40)); }
  return all;
}
const beach = x => x > 14 ? 0 : x > 0 ? (14 - x) / 10 : 1.4;
const quay = x => x > 12 ? 0 : 4;

test('in open water a boat wave does not break', () => {
  const water = field(); packet(water, .1);
  assert.equal(broke(water).length, 0);
});

test('on a shelving shore the wave breaks only where the water is shallow for it', () => {
  const water = field(beach); packet(water, .12);
  const all = broke(water);
  assert.ok(all.length > 3, `breaking places: ${all.length}`);
  for (const b of all) {
    const depth = beach(b.x);
    assert.ok(depth < 1.1, `broke at ${b.x.toFixed(1)} m in ${depth.toFixed(2)} m of water`);
    assert.ok(b.strength > 0 && b.strength <= 1 && Number.isFinite(b.dirX) && Number.isFinite(b.dirY));
    assert.ok(b.dirX > .5, 'the water runs up the beach');
  }
});

test('against a quay in deep water the wave dashes white at the wall only', () => {
  const water = field(quay); packet(water, .1);
  const all = broke(water);
  assert.ok(all.length > 0, 'it breaks at the quay');
  for (const b of all) assert.ok(b.x > 10.4 && b.x < 12.1, `at ${b.x.toFixed(2)} m`);
});

test('a small ripple does not whiten the quay or the shore', () => {
  for (const depth of [beach, quay]) { const water = field(depth); packet(water, .015); assert.equal(broke(water).length, 0); }
});

// The field reaches some 48 m round the sailor and a wake far off runs out at
// its rim, so the beach lies 5-13 m off her track (a known limit, see STATUS).
test('a boat under way past a beach makes it break, and no number goes wrong', () => {
  const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
  const shore = (x, y) => y > -12987 ? 0 : y > -12995 ? (-12987 - y) / 8 : 6;
  for (const [id, throttle] of [['rib', .35], ['mahogni', .5], ['ferry', .6]]) {
    const water = new BoatWater({ depth: shore }), s = sim.createBoat(id, { x: 0, y: -13000, theta: 0, vx: 5, vy: 0 }, calm);
    let found = 0;
    for (let i = 0; i < 12 / sim.fixedDt; i++) {
      sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, helmHold: true, difficulty: 'easy', motor: { throttle } }, { ...calm, boatWater: water }, sim.fixedDt);
      if (i % 20 === 0) for (const b of water.breakers()) { assert.ok(Number.isFinite(b.x + b.y + b.strength + b.dirX + b.dirY)); assert.ok(b.y > -12996, `${id} broke in deep water at y ${b.y}`); found++; }
    }
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.heave), id);
    assert.ok(found > 0, `${id} makes the shore break`);
  }
});
