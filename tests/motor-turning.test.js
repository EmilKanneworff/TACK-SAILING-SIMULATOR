'use strict';
// How sharply the boats on shafts turn with the wheel hard over (owner,
// 31 Dec 2026: too stiff). A half turn at speed: the time, and how far to the
// side she has come, in her own lengths. Wake boats carve on some 2 to 3
// lengths; sea trials of sport fishers give 2 to 5 (marlinmag.com).
const test = require('node:test'), assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const sim = createSimulation(), KNOT = .514444;
const env = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };

function halfTurn(id, throttle) {
  const s = sim.createBoat(id, { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, env);
  const step = steer => sim.stepBoat(s, { steer, trim: 0, motor: { throttle }, helmHold: true, difficulty: 'easy' }, env, sim.fixedDt);
  for (let t = 0; t < 45; t += sim.fixedDt) step(0);
  const speed = Math.hypot(s.vx, s.vy), x = s.x, y = s.y, dx = s.vx / speed, dy = s.vy / speed;
  let turned = 0, last = s.theta;
  for (let t = sim.fixedDt; t < 60; t += sim.fixedDt) {
    step(1); turned += Math.atan2(Math.sin(s.theta - last), Math.cos(s.theta - last)); last = s.theta;
    if (Math.abs(turned) >= Math.PI) return { knots: speed / KNOT, seconds: t, lengths: Math.abs((s.x - x) * dy - (s.y - y) * dx) / sim.profiles.get(id).length, capsized: s.capsized };
  }
  assert.fail(`${id} did not make a half turn`);
}

// Throttle for about 26-28 knots, then the longest time and widest turn.
for (const [id, throttle, seconds, lengths] of [['wakeboard', .668, 5.5, 3.2], ['sportsfisker', .785, 12, 3.2], ['mahogni', .66, 9, 4.5]]) {
  test(`${id} turns hard at speed`, () => {
    const turn = halfTurn(id, throttle);
    assert.ok(turn.knots > 22 && turn.knots < 32, `${turn.knots} knots`);
    assert.ok(!turn.capsized && turn.seconds < seconds && turn.seconds > 3, `${turn.seconds} s`);
    assert.ok(turn.lengths < lengths && turn.lengths > 1.5, `${turn.lengths} lengths`);
  });
}

// The wake boat is a propeller boat with a rudder, not a jet (owner, 31 Dec).
const make = (id, gear) => {
  const s = sim.createBoat(id, { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, env);
  s.go = (seconds, throttle, steer = 0) => {
    for (let t = 0; t < seconds; t += sim.fixedDt) sim.stepBoat(s, { steer, trim: 0, motor: { throttle }, gear, helmHold: true, difficulty: 'easy' }, env, sim.fixedDt);
    return s;
  };
  return s;
};
const turned = (s, from) => Math.abs(Math.atan2(Math.sin(s.theta - from), Math.cos(s.theta - from))) * 180 / Math.PI;
// Up to way, then the lever in neutral and the wheel hard over.
const coast = (id, throttle, seconds, gear) => { const s = make(id, gear).go(25, throttle), from = s.theta; s.go(seconds, 0, 1); return turned(s, from); };

test('the wake boat steers out of gear while she glides', () => {
  assert.ok(coast('wakeboard', .13, 8) > 15, `${coast('wakeboard', .13, 8)} degrees`);
});

test('the jetski hardly steers without gas at the same way', () => {
  const jet = coast('jetski', .13, 8), wake = coast('wakeboard', .13, 8);
  assert.ok(jet < 12 && wake > 1.8 * jet, `jetski ${jet}, wake boat ${wake}`);
});

test('with full tanks she takes a wider, slower half turn', () => {
  // Surf speed, and full throttle.
  for (const [empty, full] of [[.37, .58], [1, 1]]) {
    const turn = (throttle, ballast) => {
      const s = make('wakeboard', ballast ? { ballast: 1 } : {}); if (ballast) s.go(35, 0); s.go(40, throttle);
      const speed = Math.hypot(s.vx, s.vy), x = s.x, y = s.y, dx = s.vx / speed, dy = s.vy / speed;
      let round = 0, last = s.theta, seconds = 0;
      while (round < Math.PI && seconds < 60) { s.go(sim.fixedDt, throttle, 1); seconds += sim.fixedDt; round += Math.abs(Math.atan2(Math.sin(s.theta - last), Math.cos(s.theta - last))); last = s.theta; }
      return { seconds, metres: Math.abs((s.x - x) * dy - (s.y - y) * dx) };
    };
    const light = turn(empty, false), heavy = turn(full, true);
    assert.ok(heavy.metres > 1.15 * light.metres && heavy.seconds > 1.3 * light.seconds, `${JSON.stringify(light)} ${JSON.stringify(heavy)}`);
  }
});

test('astern the screw walks her stern to starboard; the jetski backs straight', () => {
  const astern = id => { const s = make(id, {}).go(3, 0), from = s.theta; s.go(8, -.5); return Math.atan2(Math.sin(s.theta - from), Math.cos(s.theta - from)) * 180 / Math.PI; };
  // theta grows to port: bow to port is stern to starboard.
  assert.ok(astern('wakeboard') > 10 && astern('wakeboard') < 35, `${astern('wakeboard')}`);
  assert.ok(Math.abs(astern('jetski')) < 2, `${astern('jetski')}`);
});
