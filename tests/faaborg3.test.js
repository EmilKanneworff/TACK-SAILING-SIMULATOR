'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

// The islands have no ferry berth in the chart yet, so the test lays three in
// deep open water, on the route Faaborg, Avernakø, Lyø.
const chartPath = require.resolve('../assets/sea-chart');
const installChart = require(chartPath);
let scope;
require.cache[chartPath].exports = target => { installChart(target); scope = target; };
const sim = require('../assets/simulation/node').createSimulation();
require.cache[chartPath].exports = installChart;
const BERTHS = { 'faaborg-havn': -13000, 'avernako-havn': -13600, 'lyo-havn': -14200 };
for (const port of scope.SeaChart.ports) { delete port.ferryBerth; delete port.carBerth; }
for (const [id, y] of Object.entries(BERTHS)) scope.SeaChart.ports.find(p => p.id === id).ferryBerth = { x: 0, y, heading: 0, quayX: 0, quayY: y };
// She lies bow to the quay, further out than the chart's berth.
const LIES = id => ({ x: 21.2, y: BERTHS[id] - 1.2, theta: Math.PI });

const KNOT = .514444, D = Math.PI / 180, dt = sim.fixedDt;
const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const boat = (initial = {}) => sim.createBoat('faaborg3', { x: 0, y: -16000, theta: 0, vx: 0, vy: 0, ...initial }, calm);
const speed = s => Math.hypot(s.vx, s.vy) / KNOT;
function sail(s, seconds, motor, { steer = 0, each } = {}) {
  for (let i = 1; i <= Math.round(seconds / dt); i++) {
    sim.stepBoat(s, { steer, trim: 0, crewPose: 2, helmHold: true, motor }, calm, dt);
    each?.(s, i * dt);
  }
  return s;
}
const between = (value, low, high, what) => assert.ok(value >= low && value <= high, `${what}: ${value} is outside ${low} to ${high}`);
const cruising = sail(boat(), 70, { throttle: 1 });

test('Faaborg III floats level at rest', () => {
  const s = sail(boat(), 20, {});
  between(Math.abs(s.heave), 0, .1, 'heave in metres');
  between(Math.abs(s.heel / D), 0, .3, 'heel');
  between(Math.abs(s.pitch / D), 0, .4, 'trim');
  assert.ok(speed(s) < .02);
});

test('she makes about eleven knots and needs a long way to stop', () => {
  between(speed(cruising), 10.3, 11.6, 'full speed');
  const s = structuredClone(cruising), from = [s.x, s.y];
  let seconds = 0;
  while (s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta) > .1 && seconds < 200) { sail(s, 1, { throttle: -1 }); seconds++; }
  between(seconds, 14, 40, 'seconds to stop');
  between(Math.hypot(s.x - from[0], s.y - from[1]), 45, 130, 'metres to stop');
});

test('the thrusters turn her round, and the bow thrusters turn her at rest', () => {
  const s = structuredClone(cruising);
  let turned = 0, last = s.theta, half = null;
  sail(s, 80, { throttle: 1 }, { steer: 1, each: (b, t) => {
    turned += Math.atan2(Math.sin(b.theta - last), Math.cos(b.theta - last)); last = b.theta;
    if (half === null && Math.abs(turned) > Math.PI) half = t;
  } });
  between(half, 25, 70, 'seconds for half a turn');
  const rest = sail(boat(), 20, { bow: 1 });
  // Two strong tunnels: three to five degrees a second once they bite.
  between(Math.abs(rest.theta / D), 20, 110, 'bow thruster turn');
  const spun = sail(boat(), 20, {}, { steer: 1 });
  between(Math.abs(spun.theta / D), 20, 100, 'pods athwartships');
});

test('at the quay the cars drive aboard one by one and drive off on an island', () => {
  const s = boat(LIES('faaborg-havn'));
  sail(s, 15, { moor: true, ramp: true });
  assert.equal(s.motor.moored, 'faaborg-havn');
  let most = s.motor.cars || 0;
  sail(s, 130, { moor: true, ramp: true }, { each: b => {
    assert.ok((b.motor.cars || 0) - most <= 1, 'two cars came aboard at once');
    most = Math.max(most, b.motor.cars || 0);
  } });
  const aboard = s.motor.cars, people = s.motor.passengers;
  between(aboard, 1, 17, 'cars aboard');
  between(people, 1, 147, 'passengers aboard');

  Object.assign(s, { ...LIES('avernako-havn'), vx: 0, vy: 0, omega: 0 });
  Object.assign(s.motor, { moored: null });
  const delivered = s.motor.delivered || 0;
  sail(s, 15, { moor: true, ramp: true });
  assert.equal(s.motor.moored, 'avernako-havn');
  sail(s, 130, { moor: true, ramp: true });
  assert.equal(s.motor.delivered - delivered >= 1, true, 'nothing was delivered');
  assert.equal(s.motor.lastPort, 'avernako-havn');
});

test('an open port holds her back', () => {
  const s = sail(boat(LIES('faaborg-havn')), 15, { moor: true, ramp: true });
  assert.ok(s.motor.ramp > .98);
  sail(s, 4, { throttle: 1, ramp: true });
  assert.ok(Math.abs(s.motor.order) <= .25, 'engine order ' + s.motor.order + ' with the port open');
});

test('Lillebjørn is left as she was', () => {
  const f = sim.createBoat('ferry', { x: 0, y: -16000, theta: 0, vx: 0, vy: 0 }, calm);
  sail(f, 5, {});
  assert.equal(f.motor.pods, undefined);
  assert.equal(f.motor.cars, undefined);
});
