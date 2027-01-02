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
  for (let i = 0; i <= 600; i++) {
    points.push({ t: i * .15, x, y, forwardX: Math.cos(heading), forwardY: Math.sin(heading), speed, planing, driftX: 0, driftY: 0, odo });
    heading += rate * .15; x += Math.cos(heading) * speed * .15; y += Math.sin(heading) * speed * .15; odo += speed * .15;
  }
  return { actor: { model, isMotor, isCat: false }, path: points.reverse(), time: points[0].t, state: {} };
}
const motors = sim.profiles.ALL.filter(m => m.propulsion?.positions && !m.sailboard);
const rib = sim.profiles.get('rib');
// Highest water across the track, `d` metres behind the transom of a boat that
// ran straight, between two distances out from the middle.
function across(made, model, fx, d, from = 0, to = 8) {
  const now = fx.path[0], x = now.x + model.hullSections[0][0] - d;
  let best = { h: -9, y: 0 }, low = { h: 9, y: 0 };
  for (let y = -to; y <= to; y += .05) {
    if (Math.abs(y) < from) continue;
    const h = ridge.shape(made, x, y);
    if (h > best.h) best = { h, y };
    if (h < low.h) low = { h, y };
  }
  return Object.assign(best, { low: low.h });
}
const level = (made, model, fx, d) => ridge.shape(made, fx.path[0].x + model.hullSections[0][0] - d, 0);
const beam = rib.hullBeam ?? rib.beam;

test('the water leaves a hollow at her transom and closes over it in a hump further aft the faster she goes', () => {
  for (const speed of [12, 20]) {
    const fx = ran(rib, { speed }), made = ridge.of(fx), hump = ridge.hump(beam, speed);
    assert.ok(level(made, rib, fx, .3) < -.2, 'hollow ' + level(made, rib, fx, .3));
    assert.ok(level(made, rib, fx, hump) > .4, 'hump ' + level(made, rib, fx, hump));
    assert.ok(level(made, rib, fx, hump) > level(made, rib, fx, 3.5 * hump), 'the hump is the top of the middle');
  }
  assert.ok(ridge.hump(beam, 20) > ridge.hump(beam, 12) + 2);
});

test('two tall walls stand out from the middle with a trough between, and last far aft', () => {
  const fx = ran(rib), made = ridge.of(fx);
  const wall = across(made, rib, fx, 3.2 * beam, beam * .7);
  assert.ok(wall.h > .6 && wall.h < 1.8, 'wall ' + wall.h);
  assert.ok(Math.abs(wall.y) > .7 * beam && Math.abs(wall.y) < 2.5 * beam, 'out to the side ' + wall.y);
  // Both sides, and the water between a wall and the middle lies lower.
  for (const side of [-1, 1]) {
    const x = fx.path[0].x + rib.hullSections[0][0] - 3.2 * beam;
    const high = Math.max(...[...Array(100)].map((_, i) => ridge.shape(made, x, side * (beam * .7 + i * .05))));
    assert.ok(high > .5, 'side ' + side + ' ' + high);
  }
  assert.ok(wall.low < -.05, 'trough ' + wall.low);
  // A hundred and two hundred metres astern the waves still stand.
  const far = across(made, rib, fx, 100, 0, 40), farther = across(made, rib, fx, 180, 0, 60);
  assert.ok(far.h > .05 && far.h < wall.h, 'at 100 m ' + far.h);
  assert.ok(farther.h > .015 && farther.h < far.h, 'at 180 m ' + farther.h);
});

test('the walls open a clear V behind her at every speed, and follow her speed', () => {
  // Metres out for each metre astern, at about 5, 12, 22 and 40 knots.
  for (const speed of [2.6, 6.2, 11.3, 20.6]) {
    const slope = ridge.spread(speed);
    assert.ok(slope > .28 && slope < .45, speed + ' ' + slope);
  }
  assert.ok(ridge.spread(6.2) > ridge.spread(20.6), 'widest as she climbs on to the plane');
  const fx = ran(rib, { speed: 12 }), made = ridge.of(fx);
  const out = d => Math.abs(across(made, rib, fx, d, beam * .5, 60).y);
  // 17 degrees or more from the middle to the crest, from the transom and on.
  for (const d of [10, 30, 80]) assert.ok(out(d) > d * .3, d + ' m aft, out ' + out(d));
  assert.ok(made.points.at(-1).d > 900, 'reach ' + made.points.at(-1).d);
});

test('at five knots two small smooth waves, no white water', () => {
  const made = ridge.of(ran(rib, { speed: 2.6, planing: 0 }));
  assert.ok(made.points.every(p => p.port < .12 && p.white === 0), 'low and clean');
  assert.ok(made.points.some(p => p.port > .03), 'but there');
});

test('white and the smooth lane lie far behind her, the lane longest', () => {
  const made = ridge.of(ran(rib, { speed: 12 }));
  const at = d => made.points.reduce((best, p) => Math.abs(p.d - d) < Math.abs(best.d - d) ? p : best);
  const near = at(8), far = at(150);
  assert.ok(near.white > .4 && far.white < .8 * near.white, 'white ' + [near.white, far.white]);
  assert.ok(far.old > .15, 'lace ' + far.old);
  assert.ok(far.slick > .65, 'lane ' + far.slick);
  assert.ok(at(300).slick > .5 && at(300).d > 250, 'lane at ' + at(300).d);
});

test('no ridge from a boat that is not planing, a sailing boat or the ferry', () => {
  assert.equal(ridge.of(ran(rib, { speed: .8, planing: 0 })), null);
  assert.equal(ridge.of(ran(rib, { isMotor: false })), null);
  assert.equal(ridge.of(ran(sim.profiles.get('ferry'))), null);
});

test('every motor boat has a ridge sized by her own beam and speed', () => {
  for (const model of motors) {
    const beam = model.hullBeam ?? model.beam;
    for (const speed of [5, 12, 25, 45]) {
      const h = ridge.height(model, speed, 1);
      assert.ok(Number.isFinite(h) && h >= 0 && h <= Math.min(1.35, .44 * beam) + 1e-9, model.id + ' ' + h);
    }
    assert.ok(ridge.height(model, 12, 1) > ridge.height(model, 2, 1), model.id);
  }
  assert.ok(ridge.height(sim.profiles.get('mahogni'), 20, 1) > ridge.height(sim.profiles.get('jetski'), 20, 1));
});

test('in a turn the water follows the track and the outer wall grows while the inner sinks', () => {
  // Turning to port (left) at .25 rad/s.
  const fx = ran(rib, { rate: .25 }), made = ridge.of(fx), straight = ridge.of(ran(rib));
  for (const p of made.points.slice(1, 10)) {
    const nearest = Math.min(...fx.path.map(q => Math.hypot(p.x - q.x - rib.hullSections[0][0] * q.forwardX, p.y - q.y - rib.hullSections[0][0] * q.forwardY)));
    assert.ok(nearest < 2.5, 'on the track ' + nearest);
  }
  // Outside a left turn is to starboard.
  assert.ok(Math.max(...made.points.map(p => p.star)) > 1.4 * Math.max(...straight.points.map(p => p.star)), 'outer');
  assert.ok(made.points.slice(3, 10).every(p => p.star > 3 * p.port), 'inner');
  assert.ok(straight.points.every(p => p.port === p.star), 'even running straight');
});

test('the sea is the same on every graphics level', () => {
  const fx = ran(rib, { rate: -.2 }), seen = [];
  for (const id of ['low', 'balanced', 'high', 'ultra']) {
    const list = n => Array.from({ length: n }, () => ({ v: null, set(...v) { this.v = v; }, fromArray(v) { this.v = [...v]; }, setComponent(i, v) { (this.v ??= [])[i] = v; } }));
    const water = { scene: { quality: id, graphicsProfile: { id } }, layers: new Set(), uniforms: {
      ridgeCount: {}, ridgeBox: { value: list(12) }, ridgeAt: { value: list(38) }, ridgeSide: { value: list(38) }, ridgeFoam: { value: list(38) }, ridgeStrip: { value: list(3) }, ridgeFine: {} } };
    HullWater.prototype.publishRidges.call(water, [['a', fx]]);
    const u = water.uniforms;
    seen.push(JSON.stringify([u.ridgeBox.value, u.ridgeAt.value, u.ridgeSide.value, u.ridgeFoam.value, u.ridgeStrip.value]));
  }
  // Only the fine streaks of the painting are left out on low: the field is one.
  assert.equal(new Set(seen).size, 1);
});
