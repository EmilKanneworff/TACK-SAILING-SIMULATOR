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
      assert.ok(grown > size, `${c.id} size at ${k}`);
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
