'use strict';
// The rooster tail is hidden when a boat slows or stops, and must show again
// as she gets going. Drawn with a stand-in for three.js: only the switch counts.
const test = require('node:test'), assert = require('node:assert/strict');
require('../assets/craft-kit');
require('../assets/fast-water');

function three() {
  class BufferAttribute { setUsage() { return this; } setXYZ() {} }
  class BufferGeometry { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } setIndex() {} computeVertexNormals() {} }
  class Mesh { constructor(geometry, material) { this.geometry = geometry; this.material = material; this.visible = true; } }
  class ShaderMaterial { constructor(o) { this.uniforms = o.uniforms; } }
  return { BufferGeometry, Mesh, ShaderMaterial, BufferAttribute, DoubleSide: 2, DynamicDrawUsage: 0 };
}

test('the rooster tail comes back after she has slowed down and it was hidden', () => {
  const scene = {
    T: three(), scene: { add() {} }, hullWater: { texture: null }, foamPoints: { visible: true },
    waterUniforms: { sunStrength: { value: 1 } },
    P: { bodyPoint: () => ({ x: 0, y: 0 }), waveHeightAt: () => 0 }
  };
  let strength = 1;
  const water = Object.create(globalThis.TackFastWater.prototype);
  water.tail = () => ({ strength, up: 1 });
  const s = { time: 0 }, a = { fx: 1, fy: 0, rx: 0, ry: 1 }, list = [{ x: -2, z: 0 }];
  const run = seconds => { for (let i = 0; i < seconds * 60; i++) { s.time += 1 / 60; water.plume(scene, s, a, 25, 1 / 60, list, {}); } };
  run(2);
  assert.equal(water.fan.mesh.visible, true, 'seen at speed');
  strength = 0; run(4);
  assert.equal(water.fan.mesh.visible, false, 'gone when slow');
  strength = 1; run(2);
  assert.equal(water.fan.mesh.visible, true, 'back at speed');
});
