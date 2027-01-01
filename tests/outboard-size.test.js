'use strict';
// Motorkraft also chooses how large and heavy the engine is. This holds for
// every boat that has `engine` on her card, and every outboard boat has one.
const test = require('node:test'), assert = require('node:assert/strict');
const sim = require('../assets/simulation/node').createSimulation();

const SETTINGS = [.5, 1, 2, 5, 10];
const boats = () => Object.values(sim.profiles.CONFIGS ?? {});

test('every boat with an outboard says which engine she carries', () => {
  for (const c of boats()) if (c.ignition === 'outboard') assert.ok(c.engine, `${c.id} has no engine on her card`);
});

test('a stronger engine is larger and heavier, and all numbers stay finite', () => {
  const B = sim.profiles, fitted = boats().filter(c => c.engine);
  assert.ok(fitted.length >= 3);
  for (const c of fitted) {
    let size = 0, mass = 0;
    for (const k of SETTINGS) {
      const own = B.engined(c, k), grown = B.engineSize(c, k);
      // Drawn no bigger than the biggest outboard built, about 600 hp.
      if (c.engine.hp * k <= 600 || size === 0) assert.ok(grown > size, `${c.id} size at ${k}`);
      else assert.ok(grown >= size && grown <= B.engineSize(c, Math.max(1, 600 / c.engine.hp)) + 1e-9, `${c.id} size at ${k}: ${grown}`);
      assert.ok(own.mass > mass, `${c.id} mass at ${k}`);
      for (const v of [grown, own.mass, own.hullRigMass, own.rollInertia, own.pitchInertia, own.yawInertia]) assert.ok(Number.isFinite(v) && v > 0, `${c.id} at ${k}: ${v}`);
      size = grown; mass = own.mass;
    }
    assert.equal(B.engined(c, 1), c, `${c.id} is as before at her standard`);
  }
});

test('the boat that is sailed takes the weight of the chosen engine, others do not', () => {
  const B = sim.profiles, standard = B.get('gummi').mass;
  sim.powerboat.tuning.gummi = { power: 2 };
  try {
    assert.ok(B.get({ boatId: 'gummi' }).mass > standard);
    assert.equal(B.get('gummi').mass, standard);
    assert.equal(B.get({ boatId: 'jetski' }).mass, B.get('jetski').mass);
  } finally { delete sim.powerboat.tuning.gummi; }
});

// More weight aft once threw a catamaran on her side at the top of the slider.
test('no multihull rolls hard with a bigger engine, straight or turning', () => {
  const dt = sim.fixedDt;
  for (const c of boats().filter(c => c.engine && c.hullOffsets)) for (const power of [5, 8, 9.75, 10]) for (const difficulty of ['easy', 'hard']) {
    sim.powerboat.tuning[c.id] = { power };
    try {
      const env = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty };
      const s = sim.createBoat(c.id, { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, env);
      let most = 0;
      for (const [seconds, throttle, steer] of [[10, 0, 0], [40, 1, 0], [15, 1, 1], [10, 1, 0]]) for (let i = 0; i < seconds / dt; i++) {
        sim.stepBoat(s, { steer, motor: { throttle }, difficulty, helmHold: true }, env, dt);
        most = Math.max(most, Math.abs(s.heel));
      }
      assert.ok(most < 15 * Math.PI / 180, `${c.id} at ${power} ${difficulty}: ${(most * 180 / Math.PI).toFixed(0)} degrees`);
    } finally { delete sim.powerboat.tuning[c.id]; }
  }
});
