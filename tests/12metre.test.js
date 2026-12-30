'use strict';
// 12 Metre: a heavy, narrow classic racer with most of her weight in a lead keel.
const test = require('node:test'), assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const sim = createSimulation(), P = sim.physics, KNOT = 1852 / 3600, D = P.DEG, dt = 1 / 60;
const c = P.configFor('12metre');
const field = speed => ({ ...P.DEFAULT_ENV, boatId: '12metre', difficulty: 'easy', windReferenceHeight: 10, speed,
  direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, helmHold: true });
const launch = (env, twa, trim, way = 3) => {
  const theta = (90 - twa) * D;
  return sim.createBoat('12metre', { x: 0, y: -13000, theta, vx: way * Math.cos(theta), vy: way * Math.sin(theta),
    sheet: P.sheetFromTrim(trim, '12metre'), crewPose: 2 }, env);
};
const helm = (s, theta) => P.clamp(-3.2 * P.wrap(theta - s.theta) + 1.3 * s.omega, -1, 1);
// Holds a true wind angle with the crew to windward and returns the mean of the last ten seconds.
const sail = (speed, twa, trim, { seconds = 90, spinnaker = false, way = 3 } = {}) => {
  const env = field(speed), s = launch(env, twa, trim, way), theta = (90 - twa) * D;
  let v = 0, heel = 0, n = 0, held = 0, most = 0;
  for (let i = 0; i < seconds * 60; i++) {
    const off = P.wrap(theta - s.theta);
    held = Math.abs(off) < .2 ? P.clamp(held + off * dt, -.5, .5) : 0;
    sim.stepBoat(s, { steer: P.clamp(helm(s, theta) - 1.1 * held, -1, 1), steerDigital: false, trim: 0, crewPose: 3, crew: -1,
      difficulty: 'easy', spinnaker, downwindType: 'spinnaker' }, env, dt);
    most = Math.max(most, Math.abs(s.heel));
    if (i >= (seconds - 10) * 60) { v += Math.hypot(s.vx, s.vy) / KNOT; heel += Math.abs(s.heel); n++; }
  }
  assert.ok([s.x, s.y, s.theta, s.heel, s.pitch, s.heave, s.vx, s.vy].every(Number.isFinite));
  return { knots: v / n, heel: heel / n / D, most: most / D, s };
};
const between = (value, low, high, what) => assert.ok(value > low && value < high, `${what}: ${value.toFixed(2)} not in ${low}-${high}`);

test('she has the sizes of Vim: 21.2 by 3.66 m, 2.7 m draught, 27 t and 180 m² with eleven aboard', () => {
  assert.equal(c.name, '12 Metre');
  assert.ok(Math.abs(c.length - 21.2) < .1 && Math.abs(c.beam - 3.66) < .01);
  between(c.mass, 26000, 29000, 'displacement');
  assert.ok(c.ballastMass > c.mass / 2, 'most of her weight is lead');
  assert.ok(Math.abs(c.keelBottomY + 2.7) < .05);
  between(c.mainArea + c.jibArea, 170, 185, 'sail to windward');
  assert.equal(c.crewOffsets.length, 11);
  assert.deepEqual(c.extraSails, ['spinnaker']);
});

test('at rest she floats on her waterline, level and upright, about 14 m long in the water', () => {
  const env = field(.01), s = P.createState({ boatId: '12metre' }, env);
  for (let i = 0; i < 40 * 60; i++) sim.stepBoat(s, { steer: 0, trim: 0 }, env, dt);
  between(s.heave, -.06, .06, 'heave');
  between(s.pitch / D, -.8, .8, 'pitch');
  between(s.heel / D, -2, 2, 'heel');
  const wet = c.lines.filter(row => row[3] < 0);
  between(wet.at(-1)[0] - wet[0][0], 12.8, 14.6, 'waterline');
});

test('she sails at believable speeds to windward and on a reach in 4 and 8 m/s, and faster under her spinnaker', () => {
  for (const [ms, up, reach] of [[4, [4.8, 6.6], [5.8, 8]], [8, [7, 8.8], [8, 9.8]]]) {
    between(sail(ms, 40, .9).knots, ...up, `close-hauled at ${ms} m/s`);
    between(sail(ms, 90, .45).knots, ...reach, `beam reach at ${ms} m/s`);
    const bare = sail(ms, 140, .3).knots, kite = sail(ms, 140, .3, { spinnaker: true });
    assert.ok(kite.knots > bare + .8, `spinnaker at ${ms} m/s: ${kite.knots.toFixed(2)} against ${bare.toFixed(2)}`);
  }
});

test('she heels well over in a breeze, stands up to it, and is not knocked down', () => {
  between(sail(4, 40, .9).heel, 5, 18, 'heel at 4 m/s');
  between(sail(8, 40, .9).heel, 20, 34, 'heel at 8 m/s');
  const hard = sail(12, 45, .9);
  assert.ok(!hard.s.capsized && hard.most < 60, `heel in 12 m/s: ${hard.most.toFixed(1)}`);
});

test('she is slow to get going and keeps her way', () => {
  const after = seconds => sail(8, 90, .45, { seconds, way: 0 }).knots;
  between(after(12), 0, 6.5, 'knots after 12 s from rest');
  assert.ok(after(90) > 8);
});

test('she comes through the wind and sails on the other tack', () => {
  const env = field(6), s = launch(env, 42, .9);
  const hold = (twa, seconds) => { const theta = (90 - twa) * D; for (let i = 0; i < seconds * 60; i++) sim.stepBoat(s, { steer: helm(s, theta), trim: 0, crewPose: 2, difficulty: 'easy' }, env, dt); };
  hold(42, 20);
  hold(-42, 40);
  assert.ok(Math.abs(P.wrap(s.theta - 132 * D)) < 15 * D, `heading ${s.theta / D}`);
  assert.ok(Math.hypot(s.vx, s.vy) / KNOT > 4.5, 'way after the tack');
});

test('her genoa comes down once the spinnaker is up, and goes up again when it is taken down', () => {
  const env = field(6), s = launch(env, 140, .3), theta = -50 * D;
  const hold = (spinnaker, seconds) => { for (let i = 0; i < seconds * 60; i++) sim.stepBoat(s, { steer: helm(s, theta), trim: 0, crewPose: 2, difficulty: 'easy', spinnaker, downwindType: 'spinnaker' }, env, dt); };
  hold(true, 25);
  assert.ok(s.spinnaker.hoist > .99 && s.sail.jib.area < .005, `jib ${s.sail.jib.area} with hoist ${s.spinnaker.hoist}`);
  hold(false, 25);
  assert.ok(s.sail.jib.area > c.jibArea * .9, `jib ${s.sail.jib.area} after the spinnaker`);
});
