'use strict';

// Every planing motorboat, new ones too, runs straight at full throttle on
// flat water with the trim left to the driver, at the power slider's normal
// setting and at three, five and ten times. She must stay the right way up,
// and once she is up to speed her bow must hold still: a bow that swings up
// and down on its own is porpoising, and the driver trims in before that.
// The Racerkat 40 did it from five times her power on: 4.5 degrees of swing
// at 191 knots, the trim left at 8 degrees out. And with much more engine
// than she is made for, the inflatable from three times and the RIB at ten
// stood up on the propeller at the start and went over backwards; the
// driver lets go of the throttle before that.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ALL } = require('./boats.cjs');
const sim = require('../assets/simulation/node').createSimulation();

const D = Math.PI / 180, dt = sim.fixedDt;
const planing = ALL.filter(c => c.vee && c.propulsion && !c.sailboard).map(c => c.id);
const ASK = { difficulty: 'hard', steer: 0, trim: 0, sheetTarget: 0, crewPose: 1, rig: { mainDown: true, jibDown: true }, motor: { throttle: 1, trimAuto: true } };

// The bow's swing, high less low, over the last 12 of 40 seconds.
function swing(id, power, guests) {
  const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'hard', boatId: id };
  sim.powerboat.tuning[id] = { power };
  try {
    const s = sim.createBoat(id, { x: 0, y: -20000, theta: 0, ...(guests ? { guests } : {}) }, calm);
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

const check = (id, power, guests) => {
  const r = swing(id, power, guests), who = `${id} at ${power}x${guests ? ` with guests ${guests}` : ''}`;
  assert.ok(!r.capsized, `${who} goes over at full throttle`);
  assert.ok(r.swing < 1, `${who}: the bow swings ${r.swing.toFixed(1)} degrees`);
};

for (const id of planing) test(`${id} stays upright and does not porpoise at full throttle on flat water`, () => {
  for (const power of [1, 3, 5, 10]) check(id, power);
});

// Guests as TackGuests counts them: one, and four grown-ups in all.
for (const id of ['gummi', 'rib']) test(`${id} with guests aboard stays upright at full throttle`, () => {
  for (const guests of ['1', '3']) for (const power of [1, 3, 5, 10]) check(id, power, guests);
});
