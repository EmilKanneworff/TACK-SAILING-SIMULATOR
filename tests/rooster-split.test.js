'use strict';
// Motors far apart throw a narrow tail each; motors close together keep the one
// arch they had, vertex for vertex. Drawn with a stand-in for three.js.
const test = require('node:test'), assert = require('node:assert/strict');
const sim = require('../assets/simulation/node').createSimulation();
require('../assets/craft-kit');
require('../assets/simulation/boat-cards')(globalThis);
require('../assets/exhaust-spray');
require('../assets/fast-water');

function scene(model) {
  class BufferAttribute { constructor(array) { this.array = array; } setUsage() { return this; } setXYZ(k, x, y, z) { this.array.set([x, y, z], k * 3); } }
  class BufferGeometry { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } setIndex(i) { this.index = i; } computeVertexNormals() {} dispose() {} }
  class Mesh { constructor(geometry, material) { this.geometry = geometry; this.material = material; this.visible = true; } removeFromParent() { this.gone = true; } }
  class ShaderMaterial { constructor(o) { this.uniforms = o.uniforms; } dispose() {} }
  const meshes = [];
  return {
    model, meshes, T: { BufferGeometry, Mesh, ShaderMaterial, BufferAttribute, DoubleSide: 2, DynamicDrawUsage: 0 },
    scene: { add: m => meshes.push(m) }, hullWater: { texture: null }, foamPoints: { visible: true }, waterUniforms: { sunStrength: { value: 1 } },
    P: { bodyPoint: (s, p) => ({ x: p.x, y: p.z }), waveHeightAt: () => 0 }
  };
}

// Two seconds at 25 m/s with the motors trimmed out.
function run(id, gears = [1, 1]) {
  const model = sim.profiles.get(id), view = scene(model), water = new globalThis.TackFastWater(view);
  const list = model.propulsion.positions.map(p => ({ x: p.x, z: p.z }));
  const s = { time: 0, motor: { trim: 8 * Math.PI / 180, engines: list.map((e, i) => ({ rpm: 4800, under: 1, gear: gears[i] })) } };
  const step = seconds => { for (let i = 0; i < seconds * 60; i++) { s.time += 1 / 60; water.plume(view, s, { fx: 1, fy: 0, rx: 0, ry: 1 }, 25, 1 / 60, list, {}); } };
  step(2);
  return { view, water, list, s, step };
}
const arch = (mesh, n) => { const all = mesh.geometry.attributes.position.array, each = 27 * 13 * 3; return all.slice(n * each, (n + 1) * each); };
const across = a => { const z = []; for (let i = 2; i < a.length; i += 3) z.push(-a[i]); return [Math.min(...z), Math.max(...z)]; };

test('a RIB keeps the one arch it had before the split', () => {
  const { water, list } = run('rib');
  assert.equal(water.arches(list).length, 1);
  const all = water.fan.mesh.geometry.attributes.position.array;
  assert.equal(all.length, 27 * 13 * 3);
  assert.equal(water.fan.mesh.material.uniforms.thin.value, 0);
  // Taken from the single arch as it was drawn before motors could have their own.
  assert.equal(all.reduce((sum, v, i) => sum + v * (i % 97 + 1), 0).toFixed(2), '-173239.52');
});

test('a Mahogni on shafts still throws none', () => {
  const { water, view, list } = run('mahogni');
  assert.equal(water.arches(list).length, 1);
  assert.equal(view.meshes.length, 0);
});

test('motors wide apart each throw their own narrow tail, in one mesh', () => {
  const { water, view, list } = run('racerkat');
  assert.equal(water.arches(list).length, 2);
  assert.equal(view.meshes.length, 1);
  const [left, right] = [0, 1].map(n => across(arch(water.fan.mesh, n)));
  for (const [i, [low, high]] of [left, right].entries()) assert.ok(low < list[i].z && high > list[i].z, 'round motor ' + i);
  // Dark water between them by the motors: the first row of each is narrow.
  const root = n => across(arch(water.fan.mesh, n).slice(0, 13 * 3));
  assert.ok(root(1)[0] - root(0)[1] > 1.5, 'apart at the motors');
});

test('a motor out of gear folds its own tail away and leaves the other', () => {
  const { water } = run('racerkat', [1, 0]);
  const wide = n => { const [low, high] = across(arch(water.fan.mesh, n)); return high - low; };
  assert.ok(wide(0) > .5);
  assert.ok(wide(1) < 1e-6);
  assert.equal(water.fan.mesh.visible, true);
});

test('both tails hide when she stops, come back, and go with the boat', () => {
  const { water, view, s, step } = run('racerkat');
  for (const e of s.motor.engines) e.gear = 0;
  step(4); assert.equal(water.fan.mesh.visible, false);
  for (const e of s.motor.engines) e.gear = 1;
  step(2); assert.equal(water.fan.mesh.visible, true);
  water.dispose();
  assert.ok(view.meshes.every(m => m.gone));
});

// The sheets from under the bottom are what drew straight white lines.
test('a catamaran throws her sheets from the outside of her hulls, not from the tunnel', () => {
  require('../assets/spray-sheet');
  require('../assets/simulation/powerboat-lines')(globalThis);
  require('../assets/simulation/racerkat')(globalThis);
  const model = sim.profiles.get('racerkat');
  const view = scene(model);
  view.P = { axes: () => ({ fx: 1, fy: 0, rx: 0, ry: 1 }), bodyPoint: (s, p) => ({ x: p.x, y: p.z, z: p.y }), waveHeightAt: () => 0, waterContact: () => ({ depth: .1 }) };
  view.spraySheet = { along: () => 0 };
  const sides = new globalThis.TackFastWater(view).edges(view, { time: 1, theta: 0, x: 0, y: 0, vx: 30, vy: 0, motor: { wetLength: 4 } }, {}, 30, 6);
  const out = sides.flatMap(t => t.filter(Boolean).map(p => Math.abs(p.y)));
  assert.ok(out.length > 6);
  assert.ok(Math.min(...out) > Math.max(...model.hullOffsets), Math.min(...out) + ' m from the middle');
});

// At 96 knots the Racerkat seemed to throw one great arch, to port only. The
// two are as tall, as long and as wide, and lie as far out on each side: the
// one wall was the tail beside the camera, which sits to starboard of her.
test('the two tails of a fast catamaran are each other in a mirror', () => {
  const model = sim.profiles.get('racerkat'), view = scene(model), water = new globalThis.TackFastWater(view);
  const list = model.propulsion.positions.map(p => ({ x: p.x, z: p.z }));
  const s = { time: 0, motor: { trim: 8 * Math.PI / 180, engines: list.map(() => ({ rpm: 6400, under: 1, gear: 1 })) } };
  for (let i = 0; i < 4 * 60; i++) { s.time += 1 / 60; water.plume(view, s, { fx: 1, fy: 0, rx: 0, ry: 1 }, 50, 1 / 60, list, {}); }
  const shape = n => { const a = arch(water.fan.mesh, n); let top = 0, far = Infinity, z = 0; for (let i = 0; i < a.length; i += 3) { top = Math.max(top, a[i + 1]); far = Math.min(far, a[i]); z += -a[i + 2]; } const [low, high] = across(a); return { top, far, mid: z / (a.length / 3), wide: high - low }; };
  const [port, starboard] = [0, 1].map(shape);
  assert.ok(port.top > 3, 'a tall tail at speed ' + port.top);
  for (const k of ['top', 'far', 'wide']) assert.ok(Math.abs(port[k] - starboard[k]) < .2 * Math.abs(port[k]), k + ' ' + port[k] + ' ' + starboard[k]);
  assert.ok(Math.abs(port.mid + starboard.mid) < .25, 'as far out each side ' + port.mid + ' ' + starboard.mid);
});
