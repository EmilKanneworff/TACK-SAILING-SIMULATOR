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
