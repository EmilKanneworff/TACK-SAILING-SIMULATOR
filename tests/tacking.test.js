'use strict';
// A boat at her close-hauled speed comes through the wind with the helm held over,
// as the player holds it: heading and speed are the simulation's own.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const HeldHelm = require('../assets/held-helm.js');

const sim = createSimulation(), P = sim.physics, D = P.DEG, dt = 1 / 60;

function tack(boatId, wind, difficulty) {
  const env = { ...P.DEFAULT_ENV, boatId, difficulty, speed: wind, direction: 0, gusts: 0, waveHeight: .15, chop: .2, waves: .15, shelter: false, autoRecovery: false };
  const course = 135 * D, sheet = .95;
  const s = sim.createBoat(boatId, { x: 0, y: -13000, theta: course, vx: 2 * Math.cos(course), vy: 2 * Math.sin(course), sheet, crewPose: 2, crewSide: -1, crewSideBlend: -1 }, env);
  const orders = { trim: 0, sheetTarget: sheet, crewPose: 2, difficulty, steerDigital: false };
  for (let i = 0; i < 40 / dt; i++) sim.stepBoat(s, { ...orders, steer: P.clamp(2 * P.wrap(s.theta - course) + 1.5 * s.omega, -1, 1) }, env, dt);
  const helm = new HeldHelm(P), entry = Math.hypot(s.vx, s.vy);
  let slowest = entry, way = 0;
  for (let i = 0; i < 30 / dt; i++) {
    helm.step(1, s, env, dt);
    sim.stepBoat(s, { ...orders, steer: helm.steer(s, env) }, env, dt);
    const speed = Math.hypot(s.vx, s.vy);
    slowest = Math.min(slowest, speed); way += speed * dt;
    if (P.wrap(s.theta - 90 * D) < -40 * D) return { seconds: i * dt, lengths: way / P.configFor(s).length, kept: slowest / entry, capsized: s.capsized };
  }
  return { seconds: Infinity };
}

// Boat, wind (m/s), difficulty, longest time in seconds from close-hauled to 40 degrees on the other tack.
for (const [boatId, wind, difficulty, within] of [['yacht', 5, 'hard', 10], ['yacht', 8, 'hard', 9], ['dinghy', 5, 'easy', 8], ['laser', 5, 'easy', 5]]) {
  test(`${boatId} tacks through in ${wind} m/s with the helm held over`, () => {
    const run = tack(boatId, wind, difficulty), seen = JSON.stringify(run);
    assert.ok(run.seconds < within, seen);
    assert.ok(run.lengths < 3, seen);
    // She glides through on her way, and does not stop head to wind.
    assert.ok(run.kept > .4, seen);
    assert.ok(!run.capsized, seen);
  });
}
