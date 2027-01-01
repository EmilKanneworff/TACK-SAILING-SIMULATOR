'use strict';

// The player's sliders under Detaljer can give a boat many times her engines.
// The game takes a speed above sim.saneSpeed for a broken number and puts the
// boat back (crash log 31 Dec: "fart=90 m/s" when the guard was 90), so no
// boat may get there with every slider at its top, and every number stays finite.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ids } = require('./boats.cjs');
const sim = require('../assets/simulation/node').createSimulation();

const dt = sim.fixedDt, GUARD = sim.saneSpeed;
const env = { speed: 12, direction: 200, gusts: .3, waveHeight: 0, chop: 0, shelter: false, difficulty: 'hard' };

for (const id of ids) {
  test(`${id} stays under ${GUARD} m/s with every slider at its top`, () => {
    sim.powerboat.tuning[id] = { power: 10, steer: 2, sail: 10 };
    try {
      // Heading 20 degrees: the wind from 200 is dead astern.
      const s = sim.createBoat(id, { x: 0, y: -16000, theta: 20 * Math.PI / 180, vx: 0, vy: 0 }, env);
      for (let i = 0; i * dt < 15; i++) {
        sim.stepBoat(s, { steer: 0, trim: 0, sheetTarget: .5, crewPose: 2, helmHold: true,
          motor: { throttle: Math.min(1, i * dt) } }, env, dt);
        const v = Math.hypot(s.vx, s.vy);
        assert.ok(Number.isFinite(v) && v < GUARD, `${id}: ${v.toFixed(0)} m/s after ${(i * dt).toFixed(1)} s`);
      }
    } finally { delete sim.powerboat.tuning[id]; }
  });
}
