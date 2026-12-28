'use strict';
// Gummibåd 380: one 20 hp engine with a tiller on a 3.76 m inflatable.
const test = require('node:test'), assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const sim = createSimulation(), KNOT = .514444, D = Math.PI / 180;
const env = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const run = (s, seconds, control) => { for (let i = 0; i < seconds * 60; i++) sim.stepBoat(s, { trim: 0, difficulty: 'easy', ...control }, env, sim.fixedDt); return s; };
const boat = () => sim.createBoat('gummi', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, env);
const knots = s => Math.hypot(s.vx, s.vy) / KNOT;

test('she is the size of the boat she is drawn from, with one engine', () => {
  const c = sim.profiles.get('gummi');
  assert.equal(c.name, 'Gummibåd 380');
  assert.ok(Math.abs(c.length - 3.76) < .01 && Math.abs(c.beam - 1.70) < .01);
  const s = run(boat(), 1, { steer: 0, motor: { throttle: 0 } });
  assert.equal(s.motor.engines.length, 1);
});

test('she floats level on her tubes and lies still', () => {
  const s = run(boat(), 6, { steer: 0, motor: { throttle: 0 } });
  assert.ok(Math.abs(s.pitch) < 4 * D && Math.abs(s.heel) < 2 * D, `pitch ${s.pitch / D}, heel ${s.heel / D}`);
  assert.ok(knots(s) < .5);
});

test('the bow stands up before she planes, and comes down once she does', () => {
  const s = boat();let most = 0, mostAt = 0;
  for (let i = 0; i < 20 * 60; i++) { run(s, 1 / 60, { steer: 0, motor: { throttle: 1 } }); if (s.pitch > most) { most = s.pitch; mostAt = knots(s); } }
  assert.ok(most > 8 * D && mostAt < 9, `most ${most / D}° at ${mostAt} knots`);
  assert.ok(s.pitch < 4 * D && s.pitch > 0, `planing at ${s.pitch / D}°`);
});

test('with one aboard she planes in under ten seconds and runs at some 23 knots', () => {
  const s = boat();let planed = null;
  for (let i = 0; i < 25 * 60; i++) { run(s, 1 / 60, { steer: 0, motor: { throttle: 1 } }); if (planed == null && knots(s) > 15) planed = i / 60; }
  assert.ok(planed != null && planed < 10, `15 knots after ${planed} s`);
  assert.ok(knots(s) > 20 && knots(s) < 26.5, `${knots(s).toFixed(1)} knots`);
  assert.ok(s.motor.engines[0].rpm > 5300 && s.motor.engines[0].rpm < 6200);
});

test('the tiller turns the whole engine, and she turns the way the arrow says', () => {
  const s = run(boat(), 12, { steer: 0, motor: { throttle: .8 } }), start = s.theta;
  run(s, 2, { steer: 1, motor: { throttle: .8 } });
  assert.ok(s.rudder > 20 * D, `engine turned ${s.rudder / D}°`);
  const turned = Math.atan2(Math.sin(s.theta - start), Math.cos(s.theta - start));
  // The same steer as the RIB: the same sign of turn.
  const r = run(sim.createBoat('rib', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, env), 12, { steer: 0, motor: { throttle: .8 } }), r0 = r.theta;
  run(r, 2, { steer: 1, motor: { throttle: .8 } });
  assert.equal(Math.sign(turned), Math.sign(Math.atan2(Math.sin(r.theta - r0), Math.cos(r.theta - r0))));
  assert.ok(Math.abs(turned) > 45 * D, `turned ${turned / D}°`);
});

test('Q and E do nothing with one engine', () => {
  const s = run(boat(), 4, { steer: 0, motor: { throttle: 0, bow: 1 } });
  assert.ok(Math.abs(s.omega || 0) < .02 && knots(s) < .5);
});

test('full astern she keeps her propeller in the water and the revs steady', () => {
  const s = run(boat(), 1, { steer: 0, motor: { throttle: 0 } });
  for (let i = 0; i < 12 * 60; i++) {
    run(s, 1 / 60, { steer: 0, motor: { throttle: -1 } });
    if (i < 3 * 60) continue;
    const e = s.motor.engines[0];
    assert.ok(e.under > .9 && e.rpm < 3400, `second ${(i / 60).toFixed(1)}: under ${e.under.toFixed(2)}, ${e.rpm | 0} rpm`);
  }
});

test('tilted up by hand the engine stays up under throttle, until it is lowered', () => {
  const s = run(boat(), 2, { steer: 0, motor: { throttle: 0, trim: 1, trimAuto: false } });
  assert.ok(s.motor.trim > 69 * D);
  run(s, 3, { steer: 0, motor: { throttle: 1, trimAuto: true } });
  assert.ok(s.motor.trim > 69 * D && knots(s) < 1);
  run(s, 2, { steer: 0, motor: { throttle: 0, trim: -1 } });
  assert.ok(s.motor.trim < D);
});
