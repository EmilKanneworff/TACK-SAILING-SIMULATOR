'use strict';
// Turbåd 43's mainsail and jib as cloth: the faults found while they were made.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), P = sim.physics, K = sim.cloth, D = P.DEG;
const env = { ...P.DEFAULT_ENV, boatId: 'yacht', difficulty: 'hard', windReferenceHeight: 2, speed: 6, direction: 0,
  gusts: 0, waveHeight: 0, chop: 0, shelter: false, helmHold: true };
const launch = twa => {
  const theta = (90 - twa) * D;
  return sim.createBoat('yacht', { x: 0, y: -13000, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta),
    sheet: P.sheetFromTrim(.88, 'yacht'), crewPose: 2 }, env);
};
const hold = (s, twa, seconds, watch) => {
  const theta = (90 - twa) * D;
  for (let i = 0; i < seconds * 60; i++) {
    const off = P.wrap(theta - s.theta);
    sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), steerDigital: false, trim: 0, crewPose: 2, difficulty: 'hard' }, env, 1 / 60);
    watch?.(i, K.of(s));
  }
  return s;
};

test('after a tack the whole jib stands to leeward, also her head behind the mast', () => {
  const s = hold(hold(launch(45), 45, 30), 135, 60), { jib } = K.of(s), side = Math.sign(jib.z[K.CLEW]);
  for (let row = 1; row < K.ROWS; row++)
    for (let i = 2; i < K.WIDE; i += 2) assert.ok(side * jib.z[row * K.WIDE + i] > 0, `row ${row}, ${i} of ${K.COLS} from the luff`);
});

test('her two sails lie quietly close-hauled', () => {
  let main = 0, front = 0, n = 0;
  hold(launch(45), 45, 30, (i, net) => {
    if (i < 20 * 60) return;
    const rms = t => Math.sqrt(t.u.reduce((a, u, k) => a + u * u + t.v[k] ** 2 + t.w[k] ** 2, 0) / K.NODES);
    main += rms(net); front += rms(net.jib); n++;
  });
  // With a narrow head the mainsail flogged at 6 m/s here without a pause.
  assert.ok(main / n < 1, `mainsail ${(main / n).toFixed(1)} m/s`);
  assert.ok(front / n < 1, `jib ${(front / n).toFixed(1)} m/s`);
});
