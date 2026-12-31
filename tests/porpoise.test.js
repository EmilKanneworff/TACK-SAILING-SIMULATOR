'use strict';

// Every planing motorboat, new ones too, runs straight at full throttle on
// flat water with the trim left to the driver, at the power slider's normal,
// middle and top setting. Once she is up to speed her bow must hold still: a
// bow that swings up and down on its own is porpoising, and the driver trims
// in before that. The Racerkat 40 did it from five times her power on:
// 4.5 degrees of swing at 191 knots, the trim left at 8 degrees out.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ALL } = require('./boats.cjs');
const sim = require('../assets/simulation/node').createSimulation();

const D = Math.PI / 180, dt = sim.fixedDt;
const planing = ALL.filter(c => c.vee && c.propulsion && !c.sailboard).map(c => c.id);
const ASK = { difficulty: 'hard', steer: 0, trim: 0, sheetTarget: 0, crewPose: 1, rig: { mainDown: true, jibDown: true }, motor: { throttle: 1, trimAuto: true } };

// The bow's swing, high less low, over the last 12 of 40 seconds.
function swing(id, power) {
  const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'hard', boatId: id };
  sim.powerboat.tuning[id] = { power };
  try {
    const s = sim.createBoat(id, { x: 0, y: -20000, theta: 0 }, calm);
    let low = Infinity, high = -Infinity;
    for (let t = dt; t <= 40; t += dt) {
      sim.stepBoat(s, ASK, calm, dt);
      if (t > 28) { low = Math.min(low, s.pitch); high = Math.max(high, s.pitch); }
    }
    return { swing: (high - low) / D, capsized: !!s.capsized };
  } finally { delete sim.powerboat.tuning[id]; }
}

test('the list holds the planing motorboats', () => {
  assert.ok(planing.includes('racerkat') && planing.includes('rib') && planing.length >= 9, planing.join(' '));
});

for (const id of planing) test(`${id} does not porpoise at full throttle on flat water`, () => {
  for (const power of [1, 5, 10]) {
    const r = swing(id, power);
    // A boat that rolls over at a high setting is not porpoising; that is
    // looked at elsewhere.
    if (r.capsized) continue;
    assert.ok(r.swing < 1, `${id} at ${power}x: the bow swings ${r.swing.toFixed(1)} degrees`);
  }
});
