'use strict';
// Optimist: the pram dinghy for one child, with a sprit sail of real cloth.
const test = require('node:test'), assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const sim = createSimulation(), P = sim.physics, K = sim.cloth, KNOT = 1852 / 3600, D = P.DEG, dt = 1 / 60;
const c = P.configFor('optimist');
const field = (speed, more = {}) => ({ ...P.DEFAULT_ENV, boatId: 'optimist', difficulty: 'easy', windReferenceHeight: 2, speed,
  direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, helmHold: true, ...more });
const launch = (env, twa, trim, way = 1) => {
  const theta = (90 - twa) * D;
  return sim.createBoat('optimist', { x: 0, y: -13000, theta, vx: way * Math.cos(theta), vy: way * Math.sin(theta),
    sheet: P.sheetFromTrim(trim, 'optimist'), crewPose: 2 }, env);
};
const hold = (s, env, twa, seconds, watch) => {
  const theta = (90 - twa) * D;
  for (let i = 0; i < seconds * 60; i++) {
    const off = P.wrap(theta - s.theta);
    sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), trim: 0, crewPose: 2, difficulty: 'easy' }, env, dt);
    watch?.(s, i * dt);
  }
  return s;
};
const knots = s => Math.hypot(s.vx, s.vy) / KNOT;
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;

test('she has the class sizes: a 2.31 m pram, a sprit sail of 3.3 m² and a child aboard', () => {
  assert.equal(c.name, 'Optimistjolle');
  assert.ok(Math.abs(c.length - 2.31) < .01 && Math.abs(c.beam - 1.13) < .01);
  assert.ok(c.cloth && c.sprit && c.family === 'laser');
  assert.ok(c.sailArea > 3.2 && c.sailArea < 3.4, `area ${c.sailArea}`);
  assert.ok(c.crewMass > 30 && c.crewMass < 55, `sailor ${c.crewMass} kg`);
});

test('the cloth of her sail has her area, and the rows climb to the peak', () => {
  const cut = K.cutOf(c);let area = 0;
  for (let j = 0; j < K.ROWS; j++) area += cut.width(cut.heights[j]) * cut.tall(j);
  assert.ok(Math.abs(area - c.sprit.area) < .02, `cloth ${area} of ${c.sprit.area}`);
  assert.ok(cut.slant(0) === 0 && cut.slant(cut.heights[K.ROWS - 1]) > 40 * D);
});

test('the sprit holds the peak out at its own length while she sails', () => {
  const env = field(5), s = launch(env, 60, .7), peak = K.ROWS * K.WIDE - 1, lengths = [];
  hold(s, env, 60, 12, (b, t) => {
    if (t < 4) return;
    const net = K.of(b), q = net.net.spritAt, d = Math.hypot(net.x[peak] - (net.cut.x - q.lean), net.y[peak] - q.y, net.z[peak]);
    lengths.push(d);
  });
  const rest = K.of(s).net.spritLength;
  for (const d of lengths) assert.ok(Math.abs(d - rest) < .04, `sprit ${d} of ${rest}`);
  const peakY = K.of(s).y[peak];
  assert.ok(peakY > c.boomY + 2.3, `peak at ${peakY}`);
});

test('she floats level, and a loose sheet in a breeze does not tip her to windward', () => {
  const calm = field(0), s = launch(calm, 90, .05, 0);
  hold(s, calm, 90, 5);
  assert.ok(Math.abs(s.heel) < 4 * D, `heel at rest ${s.heel / D}`);
  const env = field(4.5), b = launch(env, 90, .05, 0), heel = [];
  for (let i = 0; i < 10 * 60; i++) { sim.stepBoat(b, { steer: 0, trim: 0, difficulty: 'easy' }, env, dt); if (i > 120) heel.push(Math.abs(b.heel)); }
  assert.ok(Math.max(...heel) < 8 * D, `heel with the sail flogging ${Math.max(...heel) / D}`);
});

test('she sails as slowly as a pram: about 3 knots close-hauled and 3.5 on a reach in 10 knots', () => {
  const env = field(10 * KNOT), speed = (twa, trim) => { const s = launch(env, twa, trim, 1.5), v = []; hold(s, env, twa, 34, (b, t) => { if (t > 26) v.push(knots(b)); }); return { v: mean(v), s }; };
  const beat = speed(45, .8), reach = speed(90, .5);
  assert.ok(beat.v > 2.6 && beat.v < 3.6, `close-hauled ${beat.v}`);
  assert.ok(reach.v > 3.0 && reach.v < 4.3, `reach ${reach.v}`);
  assert.ok(reach.v > beat.v);
  for (const r of [beat, reach]) assert.ok(!r.s.capsized && Number.isFinite(r.s.x));
});

test('a fresh breeze heels her but the child keeps her up', () => {
  const env = field(14 * KNOT), s = launch(env, 60, .8, 1.5), heel = [];
  hold(s, env, 60, 25, (b, t) => { if (t > 10) heel.push(b.heel); });
  assert.ok(!s.capsized, 'capsized');
  assert.ok(Math.abs(mean(heel)) < 15 * D, `heel ${mean(heel) / D}`);
});
