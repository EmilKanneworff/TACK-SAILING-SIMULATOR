'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

// RIB 600 is modelled on a 9.45 m boat with twin 300 hp outboards. Her speed
// at each engine speed, and the times to 20 and 30 knots at about 2300 kg,
// are measured on the real boat. The simulated ones may differ by 5 per cent.
const MEASURED = [[1000, 5.6], [2000, 10.3], [3000, 24.3], [4000, 35.0], [5000, 42.9], [6000, 52.2]];
const KNOT = .514444, D = Math.PI / 180, dt = sim.fixedDt, model = sim.profiles.get('rib');
const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const rib = (initial = {}, env = calm) => sim.createBoat('rib', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0, ...initial }, env);
const speed = s => Math.hypot(s.vx, s.vy) / KNOT;
const ahead = s => (s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta)) / KNOT;
function drive(s, seconds, motor, { steer = 0, env = calm, each } = {}) {
  for (let i = 1; i <= Math.round(seconds / dt); i++) {
    sim.stepBoat(s, { steer, trim: 0, crewPose: 2, helmHold: true, difficulty: env.difficulty, motor }, env, dt);
    each?.(s, i * dt);
  }
  return s;
}
const between = (value, low, high, what) => assert.ok(value >= low && value <= high, `${what}: ${value} is outside ${low} to ${high}`);
const within = (value, wanted, share, what) => between(value, wanted * (1 - share), wanted * (1 + share), what);
const steady = (s, seconds, motor, options) => {
  let sum = 0, n = 0;
  drive(s, seconds, motor, { ...options, each: b => { sum += speed(b); n++; } });
  return sum / n;
};
// Rolling start near the measured speed, so that each step settles quickly.
const running = (knots, load) => rib({ load, vx: knots * KNOT, ...(knots > 15 && { heave: .4, pitch: .04 }) });

test('she weighs what the tested boat weighed and floats on her hull', () => {
  const heavy = rib({ load: 'full' }), light = rib();
  between(heavy.hydro.weight / 9.81, 2280, 2320, 'mass with full load');
  between(light.hydro.weight / 9.81, 1900, 2050, 'mass with a light load');
  for (const s of [heavy, light]) {
    drive(s, 12, { throttle: 0 });
    between(s.pitch / D, 0, 3.5, 'trim at rest');
    between(Math.abs(s.heel / D), 0, .4, 'heel at rest');
    assert.ok(speed(s) < .1, 'she lies still in neutral');
  }
});

for (const [rpm, knots] of MEASURED) test(`${rpm} rpm gives ${knots} knots`, () => {
  const s = running(knots, 'full'), motor = { throttle: sim.powerboat.leverFor(model, rpm) };
  drive(s, 22, motor);
  within(steady(s, 3, motor), knots, .05, 'speed in knots');
  for (const engine of s.motor.engines) within(engine.rpm, rpm, .01, 'engine speed');
});

test('she reaches 20 and 30 knots as fast as the real boat', () => {
  const s = rib({ load: 'full' });
  drive(s, 3, { throttle: 0 });
  let twenty = 0, thirty = 0, bow = 0;
  drive(s, 9, { throttle: 1 }, { each: (b, t) => {
    if (!twenty && speed(b) >= 20) twenty = t;
    if (!thirty && speed(b) >= 30) thirty = t;
    bow = Math.max(bow, b.pitch / D);
  } });
  within(twenty, 5.1, .05, 'seconds to 20 knots');
  within(thirty, 6.8, .05, 'seconds to 30 knots');
  // The bow comes up while she climbs over her own wave, and settles after.
  between(bow, 6, 12, 'greatest bow-up angle');
  between(s.pitch / D, 1, 4, 'trim once she planes');
});

test('full throttle gives 52 knots with full load and about 55 with a light one', () => {
  const heavy = running(52, 'full'), light = running(54);
  drive(heavy, 25, { throttle: 1 });
  drive(light, 25, { throttle: 1 });
  within(speed(heavy), 52.2, .05, 'heavy');
  within(speed(light), 55, .05, 'light');
  assert.ok(speed(light) > speed(heavy) + .8);
});

test('she leans into a turn at every speed and comes upright again', () => {
  for (const [throttle, knots] of [[.35, 18], [.5, 28], [.7, 40], [1, 54]]) for (const steer of [1, -1]) {
    const s = running(knots);
    drive(s, 4, { throttle });
    drive(s, 5, { throttle }, { steer });
    let least = Infinity, most = -Infinity;
    drive(s, 3, { throttle }, { steer, each: b => { least = Math.min(least, b.heel * steer / D); most = Math.max(most, b.heel * steer / D); } });
    between(least, 6, 30, `least lean at ${knots} knots`);
    between(most, 6, 35, `most lean at ${knots} knots`);
    assert.ok(s.omega * steer < -.05, 'she turns the way the wheel points');
    drive(s, 4, { throttle });
    between(Math.abs(s.heel / D), 0, 4, 'heel after the turn');
  }
});

test('the tubes only work when they are in the water', () => {
  const planing = running(40);
  drive(planing, 10, { throttle: .7 });
  const P = sim.physics, env = P.environment({ ...calm, boatId: 'rib' });
  const tubeDepth = s => Math.max(...sim.powerboat.strips(model).tubes.map(t => P.waterContact(s, { x: t.x, y: t.y, z: t.z }, env).depth));
  assert.ok(tubeDepth(planing) < 0, 'clear of the water on a straight course');
  // Pushed down on one side she is held up by that tube, more than by the bottom.
  const upright = rib(), righting = [5, 10, 15, 20].map(heel => -P.hydrostatics({ ...upright, heel: heel * D }, env, false).roll);
  assert.ok(righting.every((v, i) => v > 0 && (!i || v > righting[i - 1])), 'righting moment grows: ' + righting);
});

test('the engines turn her on the spot, one ahead and one astern', () => {
  for (const bow of [1, -1]) {
    const s = rib();
    drive(s, 10, { throttle: 0, bow });
    assert.ok(s.motor.engines[0].thrust * bow > 0 && s.motor.engines[1].thrust * bow < 0);
    between(-s.omega * bow / D, 5, 25, 'degrees a second');
    assert.ok(Math.hypot(s.x, s.y + 13000) < 6, 'within her own length');
  }
});

test('she goes astern, and steers as she does', () => {
  const s = drive(rib(), 8, { throttle: -.3 });
  between(ahead(s), -9, -3, 'speed astern');
  drive(s, 4, { throttle: -.3 }, { steer: 1 });
  assert.ok(s.omega > .05, 'wheel to starboard pulls the stern that way');
});

test('waves slam her and throw her clear, without breaking the numbers', () => {
  for (const [wind, waveHeight, throttle] of [[6, .4, .6], [8, .7, 1], [10, 1.2, 1]]) {
    const env = { ...calm, speed: wind, waveHeight, chop: .35, gusts: .2 }, s = rib({ theta: Math.PI / 2 }, env);
    let jumps = 0, flying = false, hardest = 0;
    drive(s, 30, { throttle }, { env, each: b => {
      const clear = b.motor.wetArea < .02;
      if (clear && !flying) jumps++;
      flying = clear;hardest = Math.max(hardest, b.motor.slam);
    } });
    for (const key of ['x', 'y', 'vx', 'vy', 'theta', 'heel', 'pitch', 'heave', 'omega']) assert.ok(Number.isFinite(s[key]), key);
    assert.equal(s.capsized, false);
    if (waveHeight > .5) assert.ok(jumps > 0, 'she leaves the water');
    assert.ok(hardest < 4, 'a slam is bounded');
  }
});

test('she is not the ferry: no gate, no ferry berth, and plain data on the wire', () => {
  assert.deepEqual(sim.gear.list('rib'), ['anchor', 'berth']);
  const s = drive(rib(), 2, { throttle: .3, ramp: true, moor: true });
  assert.equal(s.motor.moored, null);
  assert.equal(s.motor.ramp, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(s.motor)), s.motor);
});

test('a player who drops out leaves her in neutral', () => {
  const { neutral } = require('../assets/simulation/live-room')(sim, require('../assets/settings'), require('../assets/course-editor-model'));
  const s = running(40);
  drive(s, 5, { throttle: .7 });
  const { motor, steer } = neutral({ steer: 1, motor: { throttle: .7, bow: .5 } });
  drive(s, 25, motor, { steer });
  assert.ok(speed(s) < 3);
  assert.ok(s.motor.engines.every(engine => engine.gear === 0));
});
