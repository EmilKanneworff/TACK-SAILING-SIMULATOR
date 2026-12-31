'use strict';
// Remote boats and the picture ask for the water with a fresh env object each
// time. The same sea must give the same profile, or every water sample lays out
// the whole wave spectrum again (31 Dec: a third of the water cost of other boats).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();
const P = sim.physics;

test('the same sea asked with a new env gives the same profile and band', () => {
  const env = () => ({ speed: 8, direction: 255, waveHeight: .38, chop: .42, gusts: .3 });
  const a = P.waveProfileFor(env()), b = P.waveProfileFor(env());
  assert.equal(a, b);
  assert.equal(P.waveBand(a, .5), P.waveBand(b, .5));
});

test('a different sea gives a different profile, and none can be changed', () => {
  const a = P.waveProfileFor({ speed: 8, direction: 255, waveHeight: .38, chop: .42 });
  const b = P.waveProfileFor({ speed: 8, direction: 255, waveHeight: .9, chop: .42 });
  assert.notEqual(a, b);
  assert.ok(Object.isFrozen(a));
  assert.notEqual(a.height, b.height);
});

test('a boat sails the same with the profile reused', () => {
  const env = { speed: 8, direction: 255, waveHeight: .6, chop: .5, gusts: .3, difficulty: 'hard' };
  const run = () => { const s = sim.createBoat('laser', { x: -1900, y: -2170, theta: -.45 }, env);
    for (let i = 0; i < 20 / sim.fixedDt; i++) sim.stepBoat(s, { steer: 0, sheetTarget: .5 }, { ...env }, sim.fixedDt);
    return [s.x, s.y, s.vx, s.vy, s.heel]; };
  const one = run(), two = run();
  for (const v of one) assert.ok(Number.isFinite(v));
  assert.deepEqual(one, two);
});
