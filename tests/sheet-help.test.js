'use strict';
// A help in the game, not physics: on easy the Laser's sailor eases his sheet
// when she is pressed over, and hauls it in again when she has stood up.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), P = sim.physics, D = P.DEG, dt = 1 / 60;
const laser = P.configFor('laser'), close = P.sheetFromTrim(.7, 'laser');
// Without the help she sails as if it had never been written.
const without = run => { laser.sheetHelp = false; try { return run(); } finally { laser.sheetHelp = true; } };

// Steady wind, then a gust of 13 m/s for three seconds from t = 0.
function gust(difficulty, watch, hand = () => ({})) {
  const env = { ...P.DEFAULT_ENV, boatId: 'laser', difficulty, speed: 7, windReferenceHeight: 2, direction: 0, gusts: 0,
    waveHeight: 0, chop: 0, shelter: false, helmHold: true, autoRecovery: false }, theta = 30 * D;
  const s = sim.createBoat('laser', { x: 0, y: -13000, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta), sheet: close, crewPose: 2 }, env);
  for (let i = -8 * 60; i < 9 * 60; i++) {
    const t = i * dt;
    env.speed = 7 + 6 * (t < 3 ? P.clamp(t, 0, 1) : P.clamp(1 - (t - 3) / 1.5, 0, 1));
    const off = P.wrap(theta - s.theta), was = s.sheet;
    sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), trim: 0, sheetTarget: close, crewPose: 2, difficulty, ...hand(t, s) }, env, dt);
    watch?.(s, t, s.sheet - was);
  }
  return s;
}

test('pressed over on easy, the sailor lets some sheet run and hauls it in when she has stood up', () => {
  let eased = null, least = 1, home = null, heel = 0, fastest = 0;
  const s = gust('easy', (s, t, change) => {
    heel = Math.max(heel, Math.abs(s.heel)); least = Math.min(least, s.sheet);
    fastest = Math.max(fastest, Math.abs(change) / dt);
    if (eased === null && s.sheet < close - .01) { eased = t; assert.ok(heel > 30 * D, `she leans ${heel / D} degrees`); }
    if (eased !== null && t > eased + 1 && home === null && s.sheet > close - .003) home = t;
    assert.ok(s.sheet <= close + 1e-9, 'he never hauls further than he was asked to');
  });
  assert.ok(eased > 0 && eased < 3, `he eases ${eased} s into the gust`);
  assert.ok(close - least > .3 && close - least < .35, `by ${close - least}`);
  assert.ok(home > eased + 2 && home < eased + 8, `and is home again after ${home - eased} s`);
  assert.ok(fastest < .63, `no jerk: ${fastest} a second`);
  assert.equal(s.capsized, false);
  // Alone in the same gust she leans further.
  let alone = 0;
  without(() => gust('easy', s => { alone = Math.max(alone, Math.abs(s.heel)); assert.ok(Math.abs(s.sheet - close) < 1e-9); }));
  assert.ok(alone > heel + 2 * D, `${alone / D} degrees against ${heel / D}`);
});

test('on hard nothing is eased for you, and she sails the same to the last digit', () => {
  const trace = () => { const list = []; gust('hard', s => list.push(s.x, s.y, s.theta, s.heel, s.boom, s.sheet, s.sheetRun)); return list; };
  const now = trace(), before = without(trace);
  assert.deepEqual(now, before);
  assert.ok(now.filter((_, i) => i % 7 === 5).every(sheet => Math.abs(sheet - close) < 1e-9));
});

test('the player\'s own hand on the sheet comes first', () => {
  // Hauls in with the key while the sailor eases, and lets go of the key again.
  let from = null, low = 1, last = 0, target = close;
  gust('easy', (s, t, change) => {
    if (from === null && s.sheet < close - .2) from = t;
    if (from !== null && t > from + 1e-9 && t < from + .3) assert.ok(change > .002 || s.sheet > .999, `the key hauls at once: ${change}`);
    if (from !== null && t >= from + .3 && t < from + 2.2) assert.ok(Math.abs(s.sheet - last) < 1e-9 || t < from + .32, 'and the sheet stays where he left it');
    last = s.sheet;
  }, (t, s) => {
    if (from === null || t > from + .3) return { sheetTarget: target };
    target = s.sheet; return { sheetTarget: 1, trimKey: 1, trimFast: true };
  });
  assert.ok(from !== null, 'the sailor had begun to ease');
  // Pulls the slider home instead.
  let slid = null, reached = 0;
  gust('easy', (s, t, change) => {
    if (slid !== null && t > slid + 1e-9 && t < slid + 1.9) { assert.ok(change > 0, `hauls all the way: ${change}`); reached = s.sheet; }
    if (slid === null && s.sheet < close - .2) slid = t;
  }, () => ({ sheetTarget: slid === null ? close : 1, trimFast: true }));
  assert.ok(reached > close, `home and past it: ${reached}`);
  // Eases himself: it goes further out than the help would, and stays there.
  let out = null, kept = close;
  const s = gust('easy', (s, t) => { if (out === null && s.sheet < close - .1) out = t; low = Math.min(low, s.sheet); }, (t, s) => {
    if (out === null || t > out + .5) return { sheetTarget: kept };
    kept = s.sheet; return { sheetTarget: 0, trimKey: -1, trimFast: true };
  });
  assert.ok(low < close - .4, `out to ${low}`);
  assert.ok(Math.abs(s.sheet - kept) < .01, 'nobody hauls it in for him');
});

test('with the sheet made fast in hard gusts she stays up on easy, and no new number is sent', () => {
  const sail = (V, k) => {
    const side = k % 2 ? -1 : 1, theta = (90 - 90 * side) * D, sheet = P.sheetFromTrim(.4, 'laser');
    const env = { ...P.DEFAULT_ENV, boatId: 'laser', difficulty: 'easy', speed: V, direction: 0, gusts: .35, shelter: false, helmHold: true, autoRecovery: false };
    const s = sim.createBoat('laser', { x: 137 * k, y: -13000 + 310 * k, theta, vx: 1.5 * Math.cos(theta), vy: 1.5 * Math.sin(theta), sheet: .4, crewSide: -side, crewPose: 2, time: k * 3.7 }, env);
    for (let i = 0; i < 20 * 60 && !s.capsized; i++) {
      const off = P.wrap(theta - s.theta);
      sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), trim: 0, sheetTarget: sheet, crewPose: 2, difficulty: 'easy', helmHold: true }, env, dt);
    }
    return s;
  };
  const helped = [0, 1, 2, 3].map(k => sail(12, k)), alone = without(() => [0, 1, 2, 3].map(k => sail(12, k)));
  assert.equal(helped.filter(s => s.capsized).length, 0);
  assert.ok(alone.filter(s => s.capsized).length >= 2, 'without it some of them go over');
  assert.deepEqual(Object.keys(helped[0]).sort(), Object.keys(sail(4, 0)).sort());
  for (const id of ['dinghy', 'yacht', 'ac75', 'ac72', 'ferry', 'rib']) { assert.equal(P.configFor(id).id, id); assert.ok(!P.configFor(id).sheetHelp, id); }
});
