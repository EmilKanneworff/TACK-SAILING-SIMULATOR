'use strict';
// Libel's detailed cockpit: built only when it can be seen on a higher graphics
// setting, never on Low, and the plain parts come back when it is put away.
const test = require('node:test'), assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');

const ctx = { console: { ...console, warn() {} }, Math, Date };
ctx.globalThis = ctx; ctx.window = ctx; ctx.self = ctx;
vm.createContext(ctx);
for (const f of ['three-r160.min.js', 'boat-details.js', 'simulation/air.js', 'simulation/air-helicopter.js',
  'heli-cockpit.js', 'heli-model.js'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', f), 'utf8'), ctx, { filename: f });
const T = ctx.THREE, craft = ctx.TackAirCraft.libel;

function fly(quality, far = 5) {
  const world = ctx.TackAir.world({ water: () => 0 });
  const s = craft.physics.create(world, { x: 0, y: 0, flying: true, z: 80 });
  const model = craft.build({ T, scene: new T.Scene() });
  const camera = new T.PerspectiveCamera(); camera.position.set(far, 0, 0);
  const mode = { scene: { quality, camera }, world, cockpit: false };
  const step = () => { craft.physics.step(s, { yaw: 1 }, world, 1 / 60, { difficulty: 'easy' }); craft.update(model, s, 1 / 60, mode); };
  for (let i = 0; i < 20; i++) step();
  return { model, mode, step, s };
}
const meshes = o => { let n = 0; o.traverseVisible(x => { if (x.isMesh) n++; }); return n; };

test('on Low the cockpit is not built and she looks as before', () => {
  for (const quality of ['low', 'minimum']) {
    const { model } = fly(quality);
    assert.equal(model.pit.detail, null);
    assert.ok(model.pit.old.length > 8 && model.pit.old.every(o => o.visible));
  }
});

test('close by on a higher setting it takes the place of the plain parts, in few draw calls', () => {
  const { model, s } = fly('high'), pit = model.pit;
  assert.ok(pit.old.every(o => !o.visible));
  assert.ok(meshes(pit.detail.group) + 2 <= 7);
  let triangles = 0;
  for (const o of [pit.detail.group, pit.detail.cyclic, pit.detail.collective]) o.traverse(x => {
    if (!x.isMesh) return;
    for (const v of x.geometry.attributes.position.array) assert.ok(Number.isFinite(v));
    triangles += x.geometry.attributes.position.count / 3;
  });
  assert.ok(triangles > 2000 && triangles < 30000, `triangles ${triangles}`);
  // A lower s.pedal is right pedal: it goes forward and the left one back.
  assert.ok(Math.abs(s.pedal) > .01);
  assert.equal(pit.detail.foots[0].position.x, -s.pedal * .06);
  assert.equal(pit.detail.foots[1].position.x, s.pedal * .06);
});

test('far off it is put away, and from the cockpit it is back', () => {
  assert.equal(fly('high', 40).model.pit.detail, null);
  const { model, mode, step } = fly('balanced');
  mode.scene.camera.position.set(100, 0, 0); step();
  assert.ok(!model.pit.detail.group.visible && model.pit.old.every(o => o.visible));
  mode.cockpit = true; step();
  assert.ok(model.pit.detail.group.visible && model.pit.old.every(o => !o.visible));
});
