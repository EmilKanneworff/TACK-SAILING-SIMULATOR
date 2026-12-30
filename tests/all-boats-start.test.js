'use strict';

// Every boat in the list, new ones too, is left alone for the first seconds in a
// fresh wind, as when the game starts and the player has not touched a key. She
// must stay on her feet. auto recovery is off, so a capsize cannot hide.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ids } = require('./boats.cjs');
const sim = require('../assets/simulation/node').createSimulation();

const dt = sim.fixedDt;

for (const id of ids) {
  test(`${id} does not capsize when left alone from the start in 8 m/s`, () => {
    const env = { speed: 8, direction: 200, gusts: 0, waveHeight: .2, chop: .1, shelter: false, difficulty: 'easy', autoRecovery: false };
    const s = sim.createBoat(id, { x: 0, y: -16000, theta: 0, vx: 0, vy: 0 }, env);
    for (let i = 0; i < Math.round(12 / dt); i++) {
      sim.stepBoat(s, { steer: 0, trim: 0 }, env, dt);
      assert.ok(!s.capsized, `${id} capsized after ${(i * dt).toFixed(1)} s`);
    }
  });
}
