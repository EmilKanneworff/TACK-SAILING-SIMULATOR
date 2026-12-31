'use strict';

// Faaborg III's whole round in the sim, on the real chart: cars aboard in
// Faaborg, across to Lyø and then to Avernakø, cars ashore at each.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const chart = {};
require('../assets/sea-chart')(chart);
const sim = require('../assets/simulation/node').createSimulation();

const dt = sim.fixedDt, D = Math.PI / 180, terrain = sim.terrain;
const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// Quay point and the way out from it, as the chart lays the three berths.
const QUAY = { 'faaborg-havn': [108, -50, -2.05], 'lyo-havn': [-1299.6, -1124.3, 2.3], 'avernako-havn': [171, -1460, 1.65] };
const out = (id, d) => [QUAY[id][0] + Math.cos(QUAY[id][2]) * d - Math.sin(QUAY[id][2]) * -1.2,
  QUAY[id][1] + Math.sin(QUAY[id][2]) * d - Math.cos(QUAY[id][2]) * 1.2];

// A shortest way over water deep enough for her, clear of quays and stones.
const STEP = 12;
const clear = (x, y, margin) => {
  for (let r = 0; r <= margin; r += 8) for (let a = 0; a < (r ? 16 : 1); a++) {
    const u = x + Math.cos(a * 22.5 * D) * r, v = y + Math.sin(a * 22.5 * D) * r;
    if (terrain.floorAt(u, v) > (margin > 16 ? -3.5 : -2.2) || !terrain.dockClear(u, v, 5)) return false;
  }
  return true;
};
function route(from, to) {
  const key = (i, j) => i + ',' + j, start = from.map(v => Math.round(v / STEP)), end = to.map(v => Math.round(v / STEP));
  const open = [[0, ...start]], cost = new Map([[key(...start), 0]]), back = new Map(), seen = new Set(), free = new Map(), wide = new Map();
  while (open.length) {
    let best = 0;
    for (let k = 1; k < open.length; k++) if (open[k][0] < open[best][0]) best = k;
    const [, i, j] = open.splice(best, 1)[0], here = key(i, j);
    if (i === end[0] && j === end[1]) {
      const path = [];
      for (let k = here; k; k = back.get(k)) path.unshift(k.split(',').map(v => v * STEP));
      return path;
    }
    if (seen.has(here)) continue;
    seen.add(here);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const n = key(i + a, j + b);
      if ((!a && !b) || seen.has(n)) continue;
      if (!free.has(n)) free.set(n, clear((i + a) * STEP, (j + b) * STEP, 16));
      const near = Math.hypot(i + a - end[0], j + b - end[1]) < 3;
      if (!free.get(n) && !near) continue;
      // Deep, open water is worth a longer way round.
      if (!wide.has(n)) wide.set(n, clear((i + a) * STEP, (j + b) * STEP, 48));
      const c = cost.get(here) + Math.hypot(a, b) * (wide.get(n) ? 1 : 4);
      if (c >= (cost.get(n) ?? Infinity)) continue;
      cost.set(n, c); back.set(n, here);
      open.push([c + Math.hypot(i + a - end[0], j + b - end[1]), i + a, j + b]);
    }
  }
  return null;
}

const touched = new Set();
function step(s, motor, steer = 0) {
  sim.stepBoat(s, { steer, trim: 0, crewPose: 2, helmHold: true, motor }, calm, dt);
  // A brush with a channel buoy is the helmsman's matter, not the ferry's.
  const buoy = chart.SeaChart.marks.some(([, x, y]) => Math.hypot(x - s.x, y - s.y) < 26);
  if (s.ground?.contact && !buoy) touched.add(`${s.motor.moored || "under way"}@${s.ground.dockId ?? s.ground.part}:${Math.round(s.x)},${Math.round(s.y)}`);
}
function hold(s, seconds, motor) { for (let i = 0; i < seconds / dt; i++) step(s, motor); }

// Helm and engine towards a point, at the speed wanted, always driving ahead.
function make(s, [x, y], knots) {
  const off = wrap(Math.atan2(y - s.y, x - s.x) - s.theta), way = s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta);
  const steer = Math.max(-1, Math.min(1, s.omega * 3 - off * 2));
  const want = (Math.abs(off) > 40 * D ? Math.min(knots, 4) : knots) * .514444;
  step(s, { throttle: Math.max(0, Math.min(.8, (want - way) * .5 + want * .12)), bow: Math.abs(way) < 2.5 ? steer : 0 }, steer);
}

// Back out from a quay, follow the way across and lie to at the other side.
function voyage(s, from, to) {
  // Faaborg's outer mole lies 80 m off the ramp: she backs only a little way.
  const clearOf = out(from, 36);
  const astern = () => s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta);
  const held = () => {
    const error = wrap(QUAY[from][2] + Math.PI - s.theta);
    return Math.max(-1, Math.min(1, s.omega * 4 - error * 3));
  };
  let seconds = 0;
  for (; Math.hypot(s.x - QUAY[from][0], s.y - QUAY[from][1]) < 27 && seconds < 120; seconds += dt) step(s, { throttle: -.2, bow: held() });
  for (; astern() < -.1 && seconds < 200; seconds += dt) step(s, { throttle: .5, bow: held() });
  assert.ok(Math.hypot(s.x - clearOf[0], s.y - clearOf[1]) < 20, `she did not back clear of ${from}: ${s.x.toFixed(0)}, ${s.y.toFixed(0)}`);
  // The way ends well out on the line from the ramp, so she comes in straight.
  const path = route(clearOf, out(to, 170));
  assert.ok(path, `no water from ${from} to ${to}`);
  // Clear of the quay she swings round on the thrusters before driving on.
  const ahead = path[5];
  for (let t = 0; ; t += dt) {
    const off = wrap(Math.atan2(ahead[1] - s.y, ahead[0] - s.x) - s.theta);
    if (Math.abs(off) < 25 * D) break;
    assert.ok(t < 200, `never swung round off ${from}`);
    const turn = Math.max(-1, Math.min(1, s.omega * 4 - off * 2));
    step(s, { throttle: 0, bow: turn }, turn);
  }
  // She follows the way, always heading for a point a ship's length ahead.
  const way = [...path, out(to, 170)];
  const off = p => Math.hypot(p[0] - s.x, p[1] - s.y);
  let at = 0;
  for (let t = 0; off(way.at(-1)) > 30; t += dt) {
    assert.ok(t < 1500, `stuck on the way to ${to} at ${s.x.toFixed(0)}, ${s.y.toFixed(0)}`);
    while (at < way.length - 1 && (off(way[at + 1]) < off(way[at]) || off(way[at]) < 30)) at++;
    make(s, way[at], off(way.at(-1)) < 120 ? 4 : 7);
  }
  // Down the line at slow speed, turning onto it as she goes.
  const [u, v, out0] = QUAY[to], down = () => (s.x - u) * Math.cos(out0) + (s.y - v) * Math.sin(out0);
  for (let t = 0; down() > 55; t += dt) {
    assert.ok(t < 300, `never came down the line to ${to} at ${s.x.toFixed(0)}, ${s.y.toFixed(0)}`);
    make(s, out(to, down() - 35), 2.5);
  }
  // The last stretch: bow to the ramp, held on the line with the thrusters.
  const [qx, qy, h] = QUAY[to], heading = h + Math.PI;
  // Too far off the line close in, she backs out and comes again.
  let again = false;
  for (let t = 0; s.motor.moored !== to; t += dt) {
    assert.ok(t < 400, `never made fast at ${to}: ${s.x.toFixed(1)}, ${s.y.toFixed(1)}, ${(wrap(s.theta - heading) / D).toFixed(0)} deg`);
    const along = (s.x - qx) * Math.cos(h) + (s.y - qy) * Math.sin(h) - 21.2;
    const aside = -(s.x - qx) * Math.sin(h) + (s.y - qy) * Math.cos(h) + 1.2;
    if (along < 6 && Math.abs(aside) > 3) again = true;
    if (along > 35) again = false;
    // Bow a little towards the line while she is off it, going ahead.
    const error = wrap(heading + (!again && along > 1.5 ? Math.atan(aside / 10) : 0) - s.theta);
    const way = s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta), want = again ? -1 : Math.max(-.3, Math.min(1.2, along * .06));
    const turn = Math.max(-1, Math.min(1, s.omega * 4 - error * 2));
    step(s, { throttle: Math.max(-.6, Math.min(.5, (want - way) * .6)), bow: turn, moor: Math.abs(along) < 4 && Math.abs(aside) < 4 }, !again && along > 3 ? turn : 0);
  }
}

test('cars go from Faaborg to Lyø and Avernakø and drive ashore there', () => {
  const [x, y] = out('faaborg-havn', 21.2);
  const s = sim.createBoat('faaborg3', { x, y, theta: QUAY['faaborg-havn'][2] + Math.PI, vx: 0, vy: 0 }, calm);
  const lines = () => terrain.mooringsNear(s.x, s.y).filter(q => q.carFerry && Math.hypot(q.x - s.x, q.y - s.y) < 40).length;
  let from = 'faaborg-havn';
  for (const to of ['lyo-havn', 'avernako-havn']) {
    hold(s, 150, { moor: true, ramp: true });
    assert.equal(s.motor.moored, from);
    assert.equal(lines(), 2, `lines at ${from}`);
    assert.ok(s.motor.cars > 0, `no cars boarded at ${from}`);
    const aboard = s.motor.cars, delivered = s.motor.delivered || 0;
    hold(s, 12, {});
    assert.ok(s.motor.ramp < .02, 'the port did not close');
    voyage(s, from, to);
    assert.equal(s.motor.cars, aboard, 'cars lost on the way');
    hold(s, 130, { moor: true, ramp: true });
    assert.ok(s.motor.delivered - delivered >= aboard, `${s.motor.delivered - delivered} delivered at ${to}, ${aboard} cars aboard`);
    assert.equal(s.motor.lastPort, to);
    assert.equal(lines(), 2, `lines at ${to}`);
    from = to;
  }
  assert.deepEqual([...touched], [], `she touched ground or quay at ${[...touched].slice(0, 6).join(" ")} … ${[...touched].length} places`);
});
