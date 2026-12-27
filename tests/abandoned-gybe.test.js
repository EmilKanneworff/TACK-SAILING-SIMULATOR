'use strict';
// A gybe the helmsman gives up on: he bears away until the crew starts to bring
// the boom over, then comes back up before it is across. The crew must let the
// boom go out again. It used to stay on the centreline with the sheet all out.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), P = sim.physics, D = P.DEG, dt = 1 / 60;
const field = boatId => ({ ...P.DEFAULT_ENV, boatId, difficulty: 'medium', windReferenceHeight: 2, speed: 7.4,
  direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, helmHold: true });
const sail = (s, env, twa, seconds, more = {}) => {
  const theta = (90 - twa) * D;
  for (let i = 0; i < seconds * 60; i++) sim.stepBoat(s, { steer: P.clamp(-3.2 * P.wrap(theta - s.theta) + 1.3 * s.omega, -1, 1),
    trim: 0, crewPose: 2, difficulty: 'medium', ...more }, env, dt);
};

for (const boatId of ['dinghy', 'laser']) test(`${boatId}: the boom goes out again after a gybe that was called off`, () => {
  const env = field(boatId), theta = (90 + 105) * D;
  const s = sim.createBoat(boatId, { x: 0, y: -13000, theta, vx: 3 * Math.cos(theta), vy: 3 * Math.sin(theta),
    sheet: P.sheetFromTrim(.3, boatId), crewPose: 2 }, env);
  sail(s, env, -105, 8);
  const side = Math.sign(s.boom);
  // The crew has started to haul the boom across.
  s.gybeTarget = -side;
  sail(s, env, -105, 3, { trim: -1, trimKey: -1 });
  sail(s, env, -105, 12);
  assert.equal(s.gybeTarget, 0, 'the gybe is called off');
  assert.ok(s.sheet < .05, `sheet all out, was ${s.sheet}`);
  assert.equal(Math.sign(s.boom), side, 'the boom stays on its side');
  assert.ok(Math.abs(s.boom) > 70 * D, `boom out, was ${(s.boom / D).toFixed(1)}°`);
});

test('dinghy: a gybe that is carried through still brings the boom over', () => {
  const env = field('dinghy'), theta = (90 + 150) * D;
  const s = sim.createBoat('dinghy', { x: 0, y: -13000, theta, vx: 3 * Math.cos(theta), vy: 3 * Math.sin(theta),
    sheet: P.sheetFromTrim(.3, 'dinghy'), crewPose: 2 }, env);
  sail(s, env, -150, 8);
  const side = Math.sign(s.boom), count = s.gybeCount;
  sail(s, env, 150, 15);
  assert.ok(s.gybeCount > count, 'a gybe was made');
  assert.equal(Math.sign(s.boom), -side, 'the boom is on the new side');
  assert.ok(Math.abs(s.boom) > 30 * D, `boom out on the new side, was ${(s.boom / D).toFixed(1)}°`);
});
