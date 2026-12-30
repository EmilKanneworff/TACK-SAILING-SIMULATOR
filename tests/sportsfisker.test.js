'use strict';
// Sportsfisker 54: a sport fishing boat of 16.6 m with two V12 diesels of 1550 hp on shafts.
const test = require('node:test'), assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const sim = createSimulation(), KNOT = .514444, D = Math.PI / 180;
const env = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const run = (s, seconds, control) => { for (let i = 0; i < seconds * 60; i++) sim.stepBoat(s, { trim: 0, difficulty: env.difficulty, helmHold: true, ...control }, env, sim.fixedDt); return s; };
const boat = () => sim.createBoat('sportsfisker', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, env);
const knots = s => Math.hypot(s.vx, s.vy) / KNOT;

test('she is the size of the boats she is drawn from, with two engines', () => {
  const c = sim.profiles.get('sportsfisker');
  assert.equal(c.name, 'Sportsfisker 54');
  assert.ok(Math.abs(c.length - 16.6) < .01 && Math.abs(c.beam - 5.38) < .01);
  const s = run(boat(), 1, { steer: 0, motor: { throttle: 0 } });
  assert.equal(s.motor.engines.length, 2);
  const mass = s.hydro.weight / 9.81;
  assert.ok(mass > 34000 && mass < 40000, `mass ${mass}`);
});

test('she floats level and lies still, drawing about 1.5 m', () => {
  const s = run(boat(), 12, { steer: 0, motor: { throttle: 0 } });
  assert.ok(Math.abs(s.pitch) < 2 * D && Math.abs(s.heel) < .5 * D, `pitch ${s.pitch / D}, heel ${s.heel / D}`);
  assert.ok(knots(s) < .3);
  const c = sim.profiles.get('sportsfisker'), screw = c.propulsion.positions[0];
  const draught = -(screw.y - c.propulsion.diameter / 2 + s.heave);
  assert.ok(draught > 1.35 && draught < 1.65, `draught ${draught}`);
});

test('full throttle: she planes and runs at some 40 knots', () => {
  const s = run(boat(), 50, { steer: 0, motor: { throttle: 1 } });
  assert.ok(knots(s) > 38 && knots(s) < 43, `top ${knots(s)}`);
  assert.ok(s.pitch > 0 && s.pitch < 7 * D, `pitch ${s.pitch / D}`);
});

test('at full speed she turns in a wide arc and leans in a little', () => {
  const s = run(boat(), 35, { steer: 0, motor: { throttle: 1 } });
  let turned = 0, last = s.theta, most = 0;
  for (let i = 0; i < 12; i++) {
    run(s, 1, { steer: 1, motor: { throttle: 1 } });
    turned += Math.atan2(Math.sin(s.theta - last), Math.cos(s.theta - last)); last = s.theta;
    most = Math.max(most, Math.abs(s.heel));
  }
  assert.ok(!s.capsized && Math.abs(turned) > 45 * D, `turned ${turned / D}`);
  assert.ok(most < 15 * D, `heel ${most / D}`);
  assert.ok([s.x, s.y, s.theta, s.heave, s.pitch, s.heel].every(Number.isFinite));
});

test('one engine ahead and one astern turns her nearly on the spot', () => {
  const s = run(boat(), 15, { steer: 0, motor: { throttle: 0, bow: 1 } });
  assert.ok(Math.abs(s.omega) > 3 * D && knots(s) < 1, `${s.omega / D} deg/s, ${knots(s)} kn`);
});
