'use strict';
// Daycruiser 21: a day cruiser of 6.30 m with a cuddy and one V6 of 220 hp on a sterndrive.
const test = require('node:test'), assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const sim = createSimulation(), KNOT = .514444, D = Math.PI / 180;
const env = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const run = (s, seconds, control, e = env) => { for (let i = 0; i < seconds * 60; i++) sim.stepBoat(s, { trim: 0, difficulty: e.difficulty, helmHold: true, ...control }, e, sim.fixedDt); return s; };
const boat = (e = env) => sim.createBoat('speedboat', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, e);
const knots = s => Math.hypot(s.vx, s.vy) / KNOT;

test('she is the size of the boat she is drawn from, with one engine', () => {
  const c = sim.profiles.get('speedboat');
  assert.equal(c.name, 'Daycruiser 21');
  assert.ok(Math.abs(c.length - 6.30) < .01 && Math.abs(c.beam - 2.45) < .01);
  const s = run(boat(), 1, { steer: 0, motor: { throttle: 0 } });
  assert.equal(s.motor.engines.length, 1);
  const mass = s.hydro.weight / 9.81;
  assert.ok(mass > 1700 && mass < 1950, `mass ${mass}`);
});

test('she floats level and lies still', () => {
  const s = run(boat(), 6, { steer: 0, motor: { throttle: 0 } });
  assert.ok(Math.abs(s.pitch) < 3 * D && Math.abs(s.heel) < 1 * D, `pitch ${s.pitch / D}, heel ${s.heel / D}`);
  assert.ok(knots(s) < .3);
});

test('full throttle: she planes within fourteen seconds and runs at some 38 knots', () => {
  const s = boat();let twenty = null;
  for (let i = 0; i < 40 * 60; i++) { run(s, 1 / 60, { steer: 0, motor: { throttle: 1 } }); if (twenty == null && knots(s) > 20) twenty = i / 60; }
  assert.ok(twenty !== null && twenty < 14, `20 knots after ${twenty} s`);
  assert.ok(knots(s) > 35 && knots(s) < 41, `top ${knots(s)}`);
});

// A 5.5 m bowrider of 150 hp on film: on the plane in 3.2 s, 20 mph (17 knots)
// in 4.8 s and 30 mph (26 knots) in 7.5 s. She has more engine and more weight.
test('full throttle: 17 knots in some five seconds and 26 in some eight, as a bowrider on film', () => {
  const s = boat();let seventeen = null, twentySix = null;
  for (let i = 0; i < 12 * 60; i++) { run(s, 1 / 60, { steer: 0, motor: { throttle: 1 } }); const t = (i + 1) / 60;
    if (seventeen == null && knots(s) >= 17) seventeen = t; if (twentySix == null && knots(s) >= 26) twentySix = t; }
  assert.ok(seventeen > 3.5 && seventeen < 6.5, `17 knots after ${seventeen} s`);
  assert.ok(twentySix > 6 && twentySix < 9.5, `26 knots after ${twentySix} s`);
});

test('more throttle is always more speed', () => {
  let last = 0;
  for (const throttle of [.3, .5, .7, 1]) { const v = knots(run(boat(), 30, { steer: 0, motor: { throttle } })); assert.ok(v > last + 2, `${throttle}: ${v} after ${last}`); last = v; }
});

test('a hard turn at full speed leans her in, slows her, and does not roll her over', () => {
  const s = run(boat(), 20, { steer: 0, motor: { throttle: 1 } }), start = s.theta, before = knots(s);let most = 0;
  for (let i = 0; i < 4 * 60; i++) { run(s, 1 / 60, { steer: 1, motor: { throttle: 1 } }); most = Math.max(most, Math.abs(s.heel)); }
  const turned = Math.abs(Math.atan2(Math.sin(s.theta - start), Math.cos(s.theta - start)));
  assert.ok(!s.capsized && turned > 60 * D, `turned ${turned / D}`);
  assert.ok(most > 8 * D && most < 35 * D, `heel ${most / D}`);
  assert.ok(knots(s) < before, 'she slows in the turn');
});

test('the engine voice she borrows from the old V8 can be made', () => {
  const loops = require('../assets/engine-loops');
  assert.match(require('node:fs').readFileSync(require.resolve('../assets/outboard-audio'), 'utf8'), /speedboat:\{engine:'v8'/);
  assert.equal(loops.render('v8', 0).rpm, loops.KINDS.v8.steps[0]);
});
