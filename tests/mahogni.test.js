'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

// Mahogni V12 has the size and power of the big Italian runabouts of the 1960s
// and 70s: 8.45 m, 2.8 tonnes and twin 220 hp V8 engines on shafts. Listings of
// such boats give 40 knots, a cruise of 32 and a draught of .60 to .63 m. Those
// are held to within 5 per cent. How she rises and turns is judged from film.
const KNOT = .514444, D = Math.PI / 180, dt = sim.fixedDt, model = sim.profiles.get('mahogni');
const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const boat = (initial = {}, env = calm) => sim.createBoat('mahogni', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0, ...initial }, env);
const speed = s => Math.hypot(s.vx, s.vy) / KNOT;
const ahead = s => (s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta)) / KNOT;
function drive(s, seconds, motor, { steer = 0, env = calm, each } = {}) {
  for (let i = 1; i <= Math.round(seconds / dt); i++) {
    sim.stepBoat(s, { steer, trim: 0, crewPose: 2, helmHold: !steer, difficulty: env.difficulty, motor }, env, dt);
    each?.(s, i * dt);
  }
  return s;
}
const between = (value, low, high, what) => assert.ok(value >= low && value <= high, `${what}: ${value} is outside ${low} to ${high}`);
const within = (value, wanted, share, what) => between(value, wanted * (1 - share), wanted * (1 + share), what);
const running = knots => boat({ vx: knots * KNOT, ...(knots > 15 && { heave: .25, pitch: .06 }) });
const turned = (s, seconds, motor, options) => {
  let sum = 0, last = s.theta;
  drive(s, seconds, motor, { ...options, each: b => { sum += Math.atan2(Math.sin(b.theta - last), Math.cos(b.theta - last)); last = b.theta; } });
  return -sum / D;
};

test('she weighs 2.8 tonnes and floats level with 60 cm in the water', () => {
  const s = drive(boat(), 14, { throttle: 0 });
  within(s.hydro.weight / 9.81, 2800, .05, 'mass');
  const draught = -(sim.powerboat.lifted ? Math.min(...model.propulsion.positions.map(p => p.y - model.propulsion.diameter / 2)) : 0) - s.heave;
  within(draught, .60, .05, 'draught to the tips of the propellers');
  between(s.pitch / D, -1, 1.5, 'trim at rest');
  between(Math.abs(s.heel / D), 0, .5, 'heel at rest');
  assert.ok(speed(s) < .1, 'she lies still in neutral');
});

test('full throttle gives 40 knots, and she cruises at 32', () => {
  const top = drive(running(40), 25, { throttle: 1 });
  within(speed(top), 40, .05, 'top speed');
  const cruise = drive(running(32), 25, { throttle: sim.powerboat.leverFor(model, 3800) });
  within(speed(cruise), 32, .05, 'speed at 3800 rpm');
  for (const s of [top, cruise]) between(s.pitch / D, 2, 5, 'bow up when she planes');
});

test('she starts calmly, lifts her bow, and then runs level on the plane', () => {
  const s = drive(boat(), 3, { throttle: 0 });
  let twenty = 0, thirty = 0, bow = 0, at = 0, early = 0;
  drive(s, 14, { throttle: 1 }, { each: (b, t) => {
    if (!early && t >= 1) early = speed(b);
    if (!twenty && speed(b) >= 20) twenty = t;
    if (!thirty && speed(b) >= 30) thirty = t;
    if (b.pitch / D > bow) { bow = b.pitch / D; at = speed(b); }
  } });
  between(early, .5, 5, 'knots after the first second');
  between(twenty, 5.5, 8, 'seconds to 20 knots');
  between(thirty, 8, 12, 'seconds to 30 knots');
  between(bow, 7, 11, 'greatest bow-up angle');
  between(at, 8, 16, 'and where she has it');
  assert.ok(s.pitch / D < bow - 1.2, 'the bow comes down again');
});

test('her rudders do next to nothing until water runs past them', () => {
  // The same wheel for the same ten seconds, gliding slowly and at a fair speed.
  const slow = turned(boat({ vx: 3 * KNOT }), 6, { throttle: 0 }, { steer: 1 });
  const fast = turned(running(24), 6, { throttle: .6 }, { steer: 1 });
  between(slow, 0, 22, 'degrees in six seconds at three knots');
  assert.ok(fast > slow * 3, `${fast} degrees at speed against ${slow}`);
  // Astern the race goes the other way, and the rudders have nothing to work in.
  const astern = Math.abs(turned(drive(boat(), 3, { throttle: -.3 }), 6, { throttle: -.3 }, { steer: 1 }));
  between(astern, 0, 25, 'degrees in six seconds going astern');
});

test('one engine ahead and one astern turns her on the spot, both ways', () => {
  for (const way of [1, -1]) {
    const s = drive(boat(), 2, { throttle: 0 }), x = s.x, y = s.y, round = turned(s, 12, { throttle: 0, bow: way });
    between(round * way, 50, 130, 'degrees in twelve seconds');
    between(Math.hypot(s.x - x, s.y - y), 0, 4, 'metres she has moved');
    assert.deepEqual(s.motor.engines.map(e => e.gear), way > 0 ? [1, -1] : [-1, 1]);
  }
});

test('she leans into a wide, even turn at every speed, and comes upright again', () => {
  for (const difficulty of ['easy', 'hard']) for (const [throttle, knots] of [[.55, 22], [.78, 32], [1, 40]]) for (const steer of [1, -1]) {
    const env = { ...calm, difficulty }, s = running(knots), what = `${knots} knots, wheel ${steer}, ${difficulty}`;
    drive(s, 4, { throttle }, { env });
    drive(s, 5, { throttle }, { env, steer });
    let least = Infinity, most = -Infinity;
    drive(s, 5, { throttle }, { env, steer, each: b => { least = Math.min(least, b.heel * steer / D); most = Math.max(most, b.heel * steer / D); } });
    between(least, 6, 24, 'least lean at ' + what);
    between(most, 8, 26, 'most lean at ' + what);
    // Was 18 to 60 m; the owner asked for a sharper wheel on 31 Dec 2026.
    between(Math.hypot(s.vx, s.vy) / Math.abs(s.omega), 11, 40, 'radius at ' + what);
    drive(s, 5, { throttle }, { env });
    between(Math.abs(s.heel / D), 0, 4, 'heel after the turn at ' + what);
  }
});

test('she keeps her feet in a sea, on both levels', () => {
  for (const difficulty of ['easy', 'hard']) for (const [waveHeight, throttle] of [[.35, 1], [.6, .75]]) for (const theta of [0, 1.6, 3.1]) {
    const env = { ...calm, speed: 6, gusts: .2, waveHeight, chop: .35, difficulty }, s = boat({ theta, vx: 20 * KNOT * Math.cos(theta), vy: 20 * KNOT * Math.sin(theta) }, env);
    let worst = 0;
    drive(s, 20, { throttle }, { env, each: b => { worst = Math.max(worst, Math.abs(b.heel / D)); } });
    drive(s, 8, { throttle }, { env, steer: 1, each: b => { worst = Math.max(worst, Math.abs(b.heel / D)); } });
    assert.equal(s.capsized, false);
    assert.ok(worst < 40, `heel ${worst} in ${waveHeight} m, ${difficulty}`);
    assert.ok(Number.isFinite(s.x + s.y + s.heave + s.pitch + s.heel));
  }
});

test('off the throttle she carries her way far, and the engines astern stop her', () => {
  const glide = drive(running(30), 6, { throttle: 0 }), left = ahead(glide);
  between(left, 3, 14, 'knots left after six seconds');
  const s = drive(running(8), 7, { throttle: -.6 });
  assert.ok(ahead(s) < 1.5, 'knots after seven seconds astern: ' + ahead(s));
});

test('the same orders give the same journey', () => {
  const env = { ...calm, speed: 6, gusts: .4, waveHeight: .4, chop: .4 };
  const [a, b] = [1, 2].map(() => { const s = boat({}, env); drive(s, 6, { throttle: .8 }, { env }); drive(s, 4, { throttle: .8 }, { env, steer: 1 }); return s; });
  assert.deepEqual([a.x, a.y, a.theta, a.heel, a.pitch], [b.x, b.y, b.theta, b.heel, b.pitch]);
});

test('her fenders hang on her sides, and she has a fore deck anchor', () => {
  assert.ok(sim.gear.has('mahogni', 'fenders') && sim.gear.has('mahogni', 'anchor') && sim.gear.has('mahogni', 'berth'));
  const places = sim.gear.fenderPlaces(model);
  assert.equal(places.length, 6);
  for (const p of places) { between(p.beam, 1, 1.35, 'half beam at a fender'); between(p.y, .1, .6, 'height of a fender'); }
});
