'use strict';

// Every boat in the list, new ones too, sails a short programme in light and
// in strong wind and must never carry an invalid number (NaN or Infinity).
// It is quick on purpose: it catches a change in shared code that breaks a
// boat nobody was looking at.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

const dt = sim.fixedDt;
const WEATHER = {
  light: { speed: 4, direction: 200, gusts: .1, waveHeight: .2, chop: .1, shelter: false, difficulty: 'easy' },
  strong: { speed: 12, direction: 200, gusts: .3, waveHeight: 1.2, chop: .4, shelter: false, difficulty: 'hard' },
};
// Ahead, hard to one side, hard to the other, then astern under engine.
const PROGRAMME = [
  { seconds: 1.5, steer: 0, throttle: 1, crewPose: 2 },
  { seconds: 1.5, steer: 1, throttle: 1, crewPose: 3 },
  { seconds: 1.5, steer: -1, throttle: .5, crewPose: 1 },
  { seconds: 1, steer: .4, throttle: -1, crewPose: 2 },
];

// The first number that is not finite, as a path such as "forces.yaw".
function invalid(value, where = '', depth = 0) {
  if (typeof value === 'number') return Number.isFinite(value) ? null : where || '(state)';
  if (!value || typeof value !== 'object' || depth > 4) return null;
  for (const key of Object.keys(value)) {
    const found = invalid(value[key], where ? where + '.' + key : key, depth + 1);
    if (found) return found;
  }
  return null;
}

const ids = [...new Set(sim.profiles.ALL.map(config => config.id))];

test('the list holds every boat', () => assert.ok(ids.length >= 17, ids.join(' ')));

for (const id of ids) {
  test(`${id} sails, turns and goes astern without an invalid number`, () => {
    for (const [name, env] of Object.entries(WEATHER)) {
      const s = sim.createBoat(id, { x: 0, y: -16000, theta: 0, vx: 0, vy: 0 }, env);
      let time = 0;
      for (const leg of PROGRAMME) {
        for (let i = 0; i < Math.round(leg.seconds / dt); i++) {
          sim.stepBoat(s, { steer: leg.steer, trim: 0, sheetTarget: .5, crewPose: leg.crewPose, helmHold: true,
            motor: { throttle: leg.throttle } }, env, dt);
          time += dt;
          if (i % 15) continue;
          const bad = invalid(s);
          assert.equal(bad, null, `${id} in ${name} wind: ${bad} after ${time.toFixed(2)} s`);
        }
      }
      assert.equal(invalid(s), null, `${id} in ${name} wind at the end`);
    }
  });
}
