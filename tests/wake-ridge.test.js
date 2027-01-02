'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

const scope = {};
vm.createContext(scope);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../assets/hull-water.js'), 'utf8'), scope);
const HullWater = scope.SailingHullWater, ridge = HullWater.ridge;

// The water's own record of a boat that has run for ten seconds, newest first,
// turning `rate` rad/s (left over nought).
function ran(model, { speed = 20, planing = .9, rate = 0, isMotor = true } = {}) {
  const points = [];
  let x = 0, y = 0, heading = 0, odo = 0;
  for (let i = 0; i <= 66; i++) {
    points.push({ t: i * .15, x, y, forwardX: Math.cos(heading), forwardY: Math.sin(heading), speed, planing, driftX: 0, driftY: 0, odo });
    heading += rate * .15; x += Math.cos(heading) * speed * .15; y += Math.sin(heading) * speed * .15; odo += speed * .15;
  }
  return { actor: { model, isMotor, isCat: false }, path: points.reverse(), time: points[0].t, state: {} };
}
const motors = sim.profiles.ALL.filter(m => m.propulsion?.positions && !m.sailboard);
const rib = sim.profiles.get('rib');
// Highest water across the track, `d` metres behind the transom of a boat that ran straight.
function across(made, model, fx, d) {
  const now = fx.path[0], x = now.x + model.hullSections[0][0] - d;
  let best = { h: -1, y: 0 };
  for (let y = -3; y <= 3; y += .05) { const h = ridge.shape(made, x, y); if (h > best.h) best = { h, y }; }
  return best;
}

test('a planing motor boat heaps a ridge up behind her that runs far aft between two troughs', () => {
  const fx = ran(rib), made = ridge.of(fx);
  const close = across(made, rib, fx, 4), far = across(made, rib, fx, 40);
  assert.ok(close.h > .3 && close.h < 1.4, 'close ' + close.h);
  assert.ok(far.h > .08 && far.h < close.h, 'far ' + far.h);
  assert.ok(Math.abs(close.y) < 1, 'it lies along the middle');
  const x = fx.path[0].x + rib.hullSections[0][0] - 8, low = Math.min(...[1.6, 2, 2.4].map(y => ridge.shape(made, x, y)));
  assert.ok(low < 0, 'trough beside it ' + low);
});

test('no ridge from a boat that is not planing, a sailing boat or the ferry', () => {
  assert.equal(ridge.of(ran(rib, { speed: 3, planing: 0 })), null);
  assert.equal(ridge.of(ran(rib, { isMotor: false })), null);
  assert.equal(ridge.of(ran(sim.profiles.get('ferry'))), null);
});

test('every motor boat has a ridge sized by her own beam and speed', () => {
  for (const model of motors) {
    const beam = model.hullBeam ?? model.beam;
    for (const speed of [5, 12, 25, 45]) {
      const h = ridge.height(model, speed, 1);
      assert.ok(Number.isFinite(h) && h >= 0 && h <= Math.min(.95, .27 * beam) + 1e-9, model.id + ' ' + h);
    }
    assert.ok(ridge.height(model, 25, 1) > ridge.height(model, 9, 1), model.id);
  }
  assert.ok(ridge.height(sim.profiles.get('mahogni'), 20, 1) > ridge.height(sim.profiles.get('jetski'), 20, 1));
});

test('in a turn the ridge follows the track and a wall stands on the outside of the arm', () => {
  // Turning to port (left) at .25 rad/s.
  const fx = ran(rib, { rate: .25 }), made = ridge.of(fx);
  for (const p of made.points.slice(1, 10)) {
    const nearest = Math.min(...fx.path.map(q => Math.hypot(p.x - q.x - rib.hullSections[0][0] * q.forwardX, p.y - q.y - rib.hullSections[0][0] * q.forwardY)));
    assert.ok(nearest < 2.5, 'on the track ' + nearest);
    assert.ok(ridge.shape(made, p.x, -p.y) > .3 * p.height || p.height < .05, 'water stands there ' + [p.d, p.height, p.wide, ridge.shape(made, p.x, -p.y)]);
  }
  assert.ok(made.points.some(p => p.wall > .2), 'wall');
  // Outside a left turn is to starboard: the normal of the track going aft points to port.
  assert.ok(made.points.filter(p => p.wall > .05).every(p => p.offset < 0));
  assert.ok(ridge.of(ran(rib)).points.every(p => p.wall === 0), 'none running straight');
});

test('the sea is the same on every graphics level', () => {
  const fx = ran(rib, { rate: -.2 }), seen = [];
  for (const id of ['low', 'balanced', 'high', 'ultra']) {
    const list = () => Array.from({ length: 28 }, () => ({ v: null, set(...v) { this.v = v; } }));
    const water = { scene: { quality: id, graphicsProfile: { id } }, layers: new Set(),
      uniforms: { ridgeCount: {}, ridgeBox: { value: [{ fromArray() {} }, { fromArray() {} }] }, ridgeAt: { value: list() }, ridgeSide: { value: list() } } };
    HullWater.prototype.publishRidges.call(water, [['a', fx]]);
    seen.push(JSON.stringify([water.uniforms.ridgeAt.value, water.uniforms.ridgeSide.value]));
  }
  assert.equal(new Set(seen).size, 1);
});
