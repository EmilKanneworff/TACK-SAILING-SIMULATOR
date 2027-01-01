// At half her Motorkraft a motor boat still has half her engine, and should be
// well on her way, not stuck on the hump with her bow up. The owner found the
// boats "mærkeligt sløv" at 0,5x (1 Jan): the Mahogni sat at 8,9 knots with half
// of 700 hp, and the Gummibåd at 5,6 knots with 10 hp, because the smaller
// engine's propeller was given a smaller blade that cavitated at the hump.
const test = require('node:test'), assert = require('node:assert/strict');
const sim = require('../assets/simulation/node').createSimulation();
const P = sim.powerboat, KN = .514444, dt = sim.fixedDt;
const { ALL } = require('./boats.cjs');
const motors = P.TUNABLE.filter(id => ALL.find(c => c.id === id)?.kind === 'motor');
const ASK = { steer: 0, trim: 0, sheetTarget: 0, crewPose: 1, difficulty: 'easy', rig: { mainDown: true, jibDown: true }, motor: { throttle: 1, trimAuto: true } };

function top(id, power) {
  const env = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy', boatId: id };
  P.tuning[id] = { power };
  try {
    const s = sim.createBoat(id, { x: 0, y: -13000, theta: 0 }, env);
    let best = 0;
    for (let t = 0; t < 40; t += dt) { sim.stepBoat(s, ASK, env, dt); best = Math.max(best, Math.hypot(s.vx, s.vy) / KN); }
    return best;
  } finally { delete P.tuning[id]; }
}

test('the list holds the motor boats', () => {
  assert.ok(motors.includes('mahogni') && motors.includes('gummi') && motors.length >= 10, motors.join(' '));
});

for (const id of motors) test(`${id}: half her Motorkraft still takes her at least 45 % as fast, and more is faster`, () => {
  const half = top(id, .5), full = top(id, 1), double = top(id, 2);
  assert.ok(half >= .45 * full, `${id}: ${half.toFixed(1)} knots at 0,5x against ${full.toFixed(1)} at 1x`);
  assert.ok(full > half && double > full, `${id}: ${half.toFixed(1)} / ${full.toFixed(1)} / ${double.toFixed(1)} knots at 0,5 / 1 / 2x`);
});
