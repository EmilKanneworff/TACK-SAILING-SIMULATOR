'use strict';
// The shared core for craft that fly: a body that falls and turns as it should,
// a wing that lifts and stalls, a propeller and contact with the ground.
const test = require('node:test'), assert = require('node:assert/strict');
const scope = {}; require('../assets/simulation/air.js')(scope);
const A = scope.TackAir, D = A.D, dt = 1 / 60;

test('the angles come back as they were given', () => {
  for (const [t, p, r] of [[0, 0, 0], [30, 10, 20], [-120, -15, -40], [170, 5, 60]]) {
    const a = A.angles(A.Q.fromEuler(t * D, p * D, r * D));
    assert.ok(Math.abs(a.theta / D - t) < 1e-6 && Math.abs(a.pitch / D - p) < 1e-6 && Math.abs(a.roll / D - r) < 1e-6, `${t} ${p} ${r}: ${[a.theta, a.pitch, a.roll].map(v => (v / D).toFixed(3))}`);
  }
});

test('a body falls with gravity and keeps a spin it was given', () => {
  const s = A.createBody({}, { z: 100 });
  s.w = [0, 0, .5];
  for (let i = 0; i < 60; i++) { const acc = A.accumulator(s); A.integrate(s, acc, 1000, [1000, 1000, 1000], dt); }
  assert.ok(Math.abs(s.z - (100 - .5 * 9.81)) < .2, `${s.z.toFixed(2)} m after a second`);
  assert.ok(Math.abs(A.angles(s.q).theta - .5) < .01, 'turned half a radian');
  assert.ok(Math.abs(Math.hypot(...s.q) - 1) < 1e-9);
});

test('a wing lifts with the angle of attack, stalls and drags', () => {
  const air = A.airOf(A.world(), 0), wing = { at: [0, 0, 0], area: 16, cd0: .03, induced: .045, curve: { slope: 5, stall: 15 * D, clMax: 1.5 } };
  const lift = alpha => { const s = A.createBody({}, { z: 500, pitch: alpha * D }); s.vx = 40; const acc = A.accumulator(s); A.surface(acc, s, air, wing); return acc.F; };
  const l5 = lift(5)[2], l12 = lift(12)[2], l25 = lift(25)[2];
  assert.ok(l5 > 0 && l12 > l5 && l25 < l12, `lift ${l5.toFixed(0)} ${l12.toFixed(0)} ${l25.toFixed(0)}`);
  assert.ok(lift(5)[0] < 0, 'drag pulls back');
  // Half of 1.225 x 40² is 980 Pa; x 16 m² x 5 x 5° is about 6,800 N.
  assert.ok(l5 > 6300 && l5 < 7300, `${l5.toFixed(0)} N`);
});

test('a flap lifts more at the same angle and stalls sooner', () => {
  const air = A.airOf(A.world(), 0), wing = { at: [0, 0, 0], area: 16, curve: { slope: 5, stall: 15 * D, clMax: 1.5 }, flap: { lift: .6, alpha: 6 * D, stall: 2 * D, drag: .06 } };
  const at = (alpha, f) => { const s = A.createBody({}, { z: 500, pitch: alpha * D }); s.vx = 30; const acc = A.accumulator(s); return A.surface(acc, s, air, wing, f).cl; };
  assert.ok(at(4, 1) > at(4, 0) + .3);
  assert.ok(at(14, 1) < at(12, 1), 'with flap down she stalls before 14 degrees');
});

test('a propeller pulls hardest standing still and less as she goes faster', () => {
  const t0 = A.propThrust(110000, 0, { statik: 2600 }), t30 = A.propThrust(110000, 30, { statik: 2600 }), t60 = A.propThrust(110000, 60, { statik: 2600 });
  assert.ok(Math.abs(t0 - 2600) < 30 && t30 < t0 && t60 < t30 && t60 > 1000, [t0, t30, t60].map(Math.round).join(' '));
});

test('a point on the ground holds the body up without the numbers breaking', () => {
  const world = A.world({ ground: () => 0 }), s = A.createBody({}, { z: .5 });
  for (let i = 0; i < 600; i++) {
    const acc = A.accumulator(s);
    for (const r of [[1, 1, -.5], [1, -1, -.5], [-1, 1, -.5], [-1, -1, -.5]]) A.groundContact(acc, s, world, r, { k: 40000, c: 8000 });
    A.integrate(s, acc, 600, [600, 900, 1200], dt);
    assert.ok([s.x, s.y, s.z, s.vx, s.vy, s.vz, ...s.w, ...s.q].every(Number.isFinite));
  }
  assert.ok(s.z > .3 && s.z < .55 && Math.abs(s.vz) < .05, `${s.z.toFixed(3)} m, ${s.vz.toFixed(3)} m/s`);
});
