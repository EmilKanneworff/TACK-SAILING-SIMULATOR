'use strict';
// Both aircraft are built and moved here with the real three.js, in node, so a
// mistake in a model is found by the tests and not first in the game.
const test = require('node:test'), assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');

const ctx = { console: { ...console, warn() {} }, Math, Date };
ctx.globalThis = ctx; ctx.window = ctx; ctx.self = ctx;
vm.createContext(ctx);
for (const f of ['three-r160.min.js', 'boat-details.js', 'simulation/air.js', 'simulation/air-helicopter.js',
  'simulation/air-seaplane.js', 'heli-model.js', 'seaplane-model.js'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', f), 'utf8'), ctx, { filename: f });
const T = ctx.THREE, A = ctx.TackAir;

function check(id) {
  const craft = ctx.TackAirCraft[id];
  const world = A.world({ water: () => 0 });
  const s = craft.physics.create(world, { x: 0, y: 0, flying: true, speed: 30, z: 80 });
  const model = craft.build({ T, scene: new T.Scene() });
  let triangles = 0;
  const root = model.root || model.group || model;
  for (const mode of [{ camera: 0, cockpit: false }, { camera: 1, cockpit: true }])
    for (let i = 0; i < 30; i++) {
      craft.physics.step(s, { throttle: 1 }, world, 1 / 60, { difficulty: 'easy' });
      craft.update(model, s, 1 / 60, mode);
    }
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    triangles += (o.geometry.index ? o.geometry.index.count : p.count) / 3;
    for (const v of p.array) assert.ok(Number.isFinite(v), `${id}: NaN in ${o.name || o.type}`);
    for (const v of o.matrixWorld.elements) assert.ok(Number.isFinite(v), `${id}: NaN placement`);
  });
  assert.ok(craft.readings(s).length > 0);
  return triangles;
}

test('the helicopter builds and moves with finite numbers', () => {
  const n = check('libel');
  assert.ok(n > 500 && n < 40000, `triangles ${n}`);
});

test('the seaplane builds and moves with finite numbers', () => {
  const n = check('terne');
  assert.ok(n > 500 && n < 60000, `triangles ${n}`);
});

// Whatever an aircraft lays in the scene (spray, wake) goes with it when the
// player leaves or starts again, so nothing piles up on the water.
test('every aircraft leaves the scene as it found it', () => {
  for (const id of Object.keys(ctx.TackAirCraft)) {
    const craft = ctx.TackAirCraft[id];
    const scene = { T, scene: new T.Scene(), shedDrops() {} };
    const before = scene.scene.children.length;
    for (let round = 0; round < 3; round++) {
      const model = craft.build(scene);
      const root = model.root || model.group || model;
      scene.scene.add(root);
      const world = A.world({ water: () => 0 });
      const s = craft.physics.create(world, { x: 0, y: 0, z: 1 });
      for (let i = 0; i < 20; i++) { craft.physics.step(s, { throttle: 1 }, world, 1 / 60, { difficulty: 'easy' }); craft.update(model, s, 1 / 60, { camera: 0 }); craft.spray?.(scene, s, world, {}, 1 / 60, {}); }
      root.parent.remove(root);
      assert.equal(scene.scene.children.length, before, `${id}: ${scene.scene.children.length - before} things left in the scene after round ${round + 1}`);
    }
  }
});

// Low over waves too high for her floats the seaplane says so, as she does over glassy water.
test('on the step at lift-off speed the seaplane tells the pilot to raise the nose', () => {
  const craft = ctx.TackAirCraft.terne, w = A.world({ water: () => 0 }), s = craft.physics.create(w, { x: 0, y: 0 });
  const shows = (phase, airspeed) => craft.readings({ ...craft.physics.hud(s, w), phase, airspeed }).some(r => r[0] === 'Fart');
  // Flaps up she needs more speed than with a notch out, as a real one does.
  assert.ok(shows('på trinet', 26) && !shows('på trinet', 24), 'flaps up: shown at 51 kn, not at 47');
  s.flaps = .5;
  assert.ok(shows('på trinet', 23), 'one notch: shown at 45 kn');
  assert.ok(!shows('på trinet', 15) && !shows('i luften', 30) && !shows('pløjer', 24), 'not when slow, flying or plowing');
});

test('the seaplane warns of waves too high to land in', () => {
  const craft = ctx.TackAirCraft.terne, world = A.world({ water: () => 0 });
  const s = craft.physics.create(world, { x: 0, y: 0, flying: true, speed: 30, z: 40 });
  const says = rough => { s.rough = rough; return craft.readings(craft.physics.hud(s, world)).some(r => r[0] === 'Bølger'); };
  assert.ok(!says(.2), 'no warning in a light chop');
  assert.ok(says(1.2), 'a warning in 1.2 m waves');
});
