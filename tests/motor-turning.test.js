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
