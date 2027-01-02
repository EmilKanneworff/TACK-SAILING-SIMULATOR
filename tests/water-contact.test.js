'use strict';
// How a boat meets the water, for every boat: rules by speed and hull measures.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();
const Roll = require('../assets/bow-roller.js');

const KNOT = .514444;
const all = [...new Map(sim.profiles.ALL.map(c => [c.id, c])).values()];
const sailing = all.filter(c => c.kind !== 'motor');

test('every sailing hull shows a bow wave at eight knots and none at a walk', () => {
  for (const m of sailing) {
    assert.equal(Roll.drive(3 * KNOT, m), 0, m.id);
    assert.ok(Roll.drive(8 * KNOT, m) > .25, `${m.id} ${Roll.drive(8 * KNOT, m)}`);
    assert.ok(Roll.drive(12 * KNOT, m) >= .6, m.id);
    const wave = Roll.stemWave(0, Roll.drive(8 * KNOT, m), m);
    assert.ok(wave.rise > 0 && wave.rise <= .125 && wave.white > .25, m.id);
    assert.equal(Roll.stemWave(-1, 1, m).white, 0, 'nothing ahead of the stem');
  }
});

// fast-water.js and exhaust-spray.js in a world of their own.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function load(file, scope) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets', file), 'utf8'), scope);
  return scope;
}
const FastWater = load('fast-water.js', { TackCraftKit: { clamp, mix, smooth } }).TackFastWater;

test('a thrown sheet tears to drops before it is a long straight rod', () => {
  for (const m of all.filter(c => c.kind === 'motor')) {
    for (const knots of [20, 35, 55]) {
      const V = knots * KNOT, long = V * FastWater.sheetLife(V, m.length);
      assert.ok(long <= Math.max(5, m.length), `${m.id} at ${knots} kn holds ${long.toFixed(1)} m of sheet`);
    }
    // At speed no two moments throw the same, so no edge is ruled.
    const threads = Array.from({ length: 12 }, () => ({ vx: 1, vy: 1, vh: 1, strength: 1 }));
    const rows = [0, .06, .12, .18].map(t => FastWater.ragged(threads, t, 0, 15));
    const strengths = rows.flat().map(p => p.strength);
    assert.ok(Math.min(...strengths) < .5 && Math.max(...strengths) > .9, m.id);
    assert.deepEqual(FastWater.ragged(threads, 1, 0, 3).map(p => p.strength), threads.map(() => 1));
  }
});

// The dots the transom exhausts throw in one second at a given speed.
function thrown(speed) {
  class Attribute { constructor(a, n) { this.array = a; this.n = n; } setUsage() { return this; } setXYZ() {} setXYZW() {} }
  const dots = { splash: 0 };
  const T = { BufferGeometry: class { setAttribute() {} setDrawRange() {} }, BufferAttribute: Attribute, DynamicDrawUsage: 0,
    ShaderMaterial: class { constructor(o) { this.uniforms = o.uniforms; } }, Points: class {}, Vector3: class { set() {} } };
  const scope = load('exhaust-spray.js', { performance });
  const scene = { T, scene: { add() {} }, model: { id: 'mahogni', propulsion: {} }, graphicsProfile: { reflectionSize: 1 },
    P: { axes: () => ({ fx: 1, fy: 0, rx: 0, ry: -1 }), bodyPoint: () => ({ x: 0, y: 0, z: .3 }), waveHeightAt: () => 0 } };
  const cloud = scope.TackExhaust.cloud(scene), add = cloud.add.bind(cloud);
  cloud.add = (...a) => { if (a[14] || a[15]) dots.splash++; return add(...a); };
  for (let i = 0; i < 30; i++) scope.TackExhaust.inboard(scene, { time: i / 30, theta: 0, vx: speed, vy: 0, motor: { engines: [{ rpm: 4000 }] } }, 1 / 30, {}, [{ x: -4, y: .2, z: 0 }]);
  return dots.splash;
}
test('the exhausts at the transom do not trail long streaks at speed', () => {
  const idle = thrown(0), fast = thrown(18);
  assert.ok(idle > 60 && fast < .45 * idle, `${idle} standing, ${fast} at speed`);
});

test('the ferry driven far past hull speed raises no dark hump free of her stem', () => {
  const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' }, dt = sim.fixedDt;
  sim.powerboat.tuning.ferry = { power: 10 };
  try {
    const water = new sim.boatWater.BoatWater({ depth: () => 60 });
    const s = sim.createBoat('ferry', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, calm);
    for (let t = 0; t < 30; t += dt) {
      sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, helmHold: true, difficulty: 'easy', motor: { throttle: 1 } }, { ...calm, boatWater: water }, dt);
      water.advance(s);
    }
    assert.ok(s.vx > 18 * KNOT, 'she runs ' + s.vx / KNOT);
    const stem = sim.profiles.get('ferry').hullSections.at(-1)[0];
    let most = 0;
    for (let ahead = 0; ahead <= 4; ahead += .25) for (let z = -1.5; z <= 1.5; z += .5) most = Math.max(most, water.heightAt(s.x + stem + ahead, s.y + z));
    assert.ok(most < .25, 'a hump of ' + most.toFixed(2) + ' m ahead of her stem');
  } finally { delete sim.powerboat.tuning.ferry; }
});
