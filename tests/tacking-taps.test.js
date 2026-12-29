'use strict';
// The owner steers with short taps of the helm keys. Two or three quick ones
// towards the wind put a keelboat's helm over, so that she comes through.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const HeldHelm = require('../assets/held-helm.js');

const sim = createSimulation(), P = sim.physics, D = P.DEG, dt = 1 / 60;

// Keys down for a quarter of a second, one second apart: `keys` is a list of 1 and -1.
function steer(boatId, keys, { difficulty = 'hard', wind = 8, course = 133, seconds = 30 } = {}) {
  const env = { ...P.DEFAULT_ENV, boatId, difficulty, speed: wind, direction: 0, gusts: 0, waveHeight: .15, chop: .2, waves: .15, shelter: false, autoRecovery: false };
  const theta = course * D, sheet = .95;
  const s = sim.createBoat(boatId, { x: 0, y: -13000, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta), sheet, crewPose: 2, crewSide: -1, crewSideBlend: -1 }, env);
  const orders = { trim: 0, sheetTarget: sheet, crewPose: 2, difficulty, steerDigital: false };
  for (let i = 0; i < 60 / dt; i++) sim.stepBoat(s, { ...orders, steer: P.clamp(2 * P.wrap(s.theta - theta) + 1.5 * s.omega, -1, 1) }, env, dt);
  const helm = new HeldHelm(P), side = Math.sign(s.wind.twa), entry = Math.hypot(s.vx, s.vy), angles = [];
  let through = Infinity, slowest = entry;
  for (let i = 0; i < seconds / dt; i++) {
    const n = Math.floor(i / 60), down = n < keys.length && i % 60 < 15;
    helm.step(down ? keys[n] : 0, s, env, dt);
    sim.stepBoat(s, { ...orders, steer: helm.steer(s, env) }, env, dt);
    if (i % 60 === 59) angles.push(helm.angle / D);
    slowest = Math.min(slowest, Math.hypot(s.vx, s.vy));
    if (through === Infinity && Math.sign(s.wind.twa) !== side && Math.abs(s.wind.twa) > 40 * D) through = i * dt;
  }
  return { through, angles, kept: slowest / entry };
}

for (const boatId of ['yacht', 'dinghy', 'folkboat']) for (const difficulty of ['easy', 'hard']) {
  test(`${boatId} tacks on two taps in 8 m/s, ${difficulty}`, () => {
    const run = steer(boatId, [1, 1], { difficulty }), seen = JSON.stringify(run);
    assert.ok(run.through < 20, seen);
    assert.ok(run.kept > .35, seen);
  });
}

test('the yacht tacks quicker on three taps', () => {
  const run = steer('yacht', [1, 1, 1]);
  assert.ok(run.through < 11, JSON.stringify(run));
});

// The same keys with the quick taps switched off: the helm as it was before.
function asBefore(boatId, keys, options) {
  const c = P.configFor({ boatId }), was = c.tackTaps;
  c.tackTaps = false;
  try { return steer(boatId, keys, options).angles.at(-1); } finally { c.tackTaps = was; }
}
const now = (boatId, keys, options) => steer(boatId, keys, options).angles.at(-1);

test('one tap is still a small correction, and two taps back put the helm amidships', () => {
  assert.equal(now('yacht', [1], { seconds: 2 }), asBefore('yacht', [1], { seconds: 2 }));
  assert.ok(now('yacht', [1], { seconds: 2 }) < 4);
  assert.equal(now('yacht', [1, 1, -1, -1], { seconds: 5 }), 0);
});

test('taps off the wind, and in other boats, are as they were', () => {
  // Bearing away, and a reach with the key towards the wind.
  for (const [boatId, keys, options] of [['yacht', [-1, -1], { seconds: 3 }], ['yacht', [1, 1], { course: 180, seconds: 3 }], ['laser', [1, 1], { seconds: 3 }]]) {
    assert.equal(now(boatId, keys, options), asBefore(boatId, keys, options), boatId);
  }
});
