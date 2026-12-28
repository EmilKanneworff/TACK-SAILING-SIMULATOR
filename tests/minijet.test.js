'use strict';
// Minijet 22: a jet boat of aluminium, 3.05 m long, with a water scooter's 60 hp.
const test = require('node:test'), assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const sim = createSimulation(), KNOT = .514444, D = Math.PI / 180;
const env = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const run = (s, seconds, control, e = env) => { for (let i = 0; i < seconds * 60; i++) sim.stepBoat(s, { trim: 0, difficulty: e.difficulty, helmHold: true, ...control }, e, sim.fixedDt); return s; };
const boat = (e = env) => sim.createBoat('minijet', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, e);
const knots = s => Math.hypot(s.vx, s.vy) / KNOT;
const turnOf = (s, start) => Math.atan2(Math.sin(s.theta - start), Math.cos(s.theta - start));

test('she is the size of the craft she is drawn from, with a pump and one seated driver', () => {
  const c = sim.profiles.get('minijet');
  assert.equal(c.name, 'Minijet 22');
  assert.ok(Math.abs(c.length - 3.05) < .01 && Math.abs(c.beam - 1.42) < .01 && c.jet && c.helmSeat?.wheel);
  const s = run(boat(), 1, { steer: 0, motor: { throttle: 0 } });
  assert.equal(s.motor.engines.length, 1);
  assert.ok(s.hydro.weight / 9.81 > 300 && s.hydro.weight / 9.81 < 330, `mass ${s.hydro.weight / 9.81}`);
});

test('she floats level with the driver in the seat and lies still', () => {
  const s = run(boat(), 6, { steer: 0, motor: { throttle: 0 } });
  assert.ok(Math.abs(s.pitch) < 4 * D && Math.abs(s.heel) < 1 * D, `pitch ${s.pitch / D}, heel ${s.heel / D}`);
  assert.ok(knots(s) < .3);
});

test('full lever: she lifts her bow, planes, and runs at some 32 knots', () => {
  for (const difficulty of ['easy', 'hard']) {
    const e = { ...env, difficulty }, s = boat(e);let most = 0, twenty = null;
    for (let i = 0; i < 25 * 60; i++) { run(s, 1 / 60, { steer: 0, motor: { throttle: 1 } }, e); most = Math.max(most, s.pitch); if (twenty == null && knots(s) > 20) twenty = i / 60; }
    assert.ok(most > 3 * D && most < 10 * D, `bow up ${most / D}°`);
    assert.ok(twenty != null && twenty < 6, `20 knots after ${twenty} s`);
    assert.ok(knots(s) > 30 && knots(s) < 35, `${knots(s).toFixed(1)} knots`);
    assert.ok(s.pitch > 1 * D && s.pitch < 5 * D && Math.abs(s.heel) < 2 * D, `planing at ${s.pitch / D}°, heel ${s.heel / D}°`);
  }
});

test('more lever is always more speed', () => {
  const s = boat(), found = [];
  for (const throttle of [.2, .4, .7, .85, 1]) { run(s, 10, { steer: 0, motor: { throttle } }); found.push(knots(s)); }
  assert.ok(found.every((v, i) => !i || v > found[i - 1] + .8), 'knots: ' + found.map(v => v.toFixed(1)));
});

test('the nozzle turns her the way the arrow says, as the jetski, and tight', () => {
  const s = run(boat(), 12, { steer: 0, motor: { throttle: .8 } }), start = s.theta;
  run(s, 2, { steer: 1, motor: { throttle: .8 } });
  const j = run(sim.createBoat('jetski', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, env), 12, { steer: 0, motor: { throttle: .8 } }), j0 = j.theta;
  run(j, 2, { steer: 1, motor: { throttle: .8 } });
  assert.equal(Math.sign(turnOf(s, start)), Math.sign(turnOf(j, j0)));
  assert.ok(Math.abs(turnOf(s, start)) > 60 * D, `turned ${turnOf(s, start) / D}°`);
  assert.ok(!s.capsized && s.motor.rider.on, 'the driver stays in');
});

test('the bucket takes her astern slowly', () => {
  const s = run(boat(), 6, { steer: 0, motor: { throttle: -1 } });
  const way = s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta);
  assert.ok(way < -.2 && way > -3, `astern at ${way} m/s`);
});
