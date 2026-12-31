'use strict';
// Every ferry, Faaborg III and every motor yacht's diesel builds the same
// picture of propeller water. Worked out for each boat, it stood for half the
// time it takes to build the ferry: a stop of a fifth of a second on a slow
// computer when another player's ferry came in sight. It is worked out once.
const test = require('node:test'), assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');

const ctx = { console: { ...console, warn() {} }, Math, Date };
ctx.globalThis = ctx; ctx.window = ctx; ctx.self = ctx;
vm.createContext(ctx);
for (const f of ['three-r160.min.js', 'ferry-effects.js'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', f), 'utf8'), ctx, { filename: f });
const T = ctx.THREE;
const build = () => new ctx.TackFerryEffects({ T, scene: new T.Scene(), isRemoteActor: true });
// FNV-1a over the bytes: the picture as it was drawn before it was kept.
const sum = data => { let h = 2166136261; for (const b of data) h = Math.imul(h ^ b, 16777619) >>> 0; return h; };

test('the propeller water picture is worked out once, and looks as before', () => {
  const one = build(), two = build();
  const a = one.waterMesh.material.map, b = two.waterMesh.material.map;
  assert.equal(a.image.width, 256); assert.equal(a.image.height, 128);
  assert.equal(sum(a.image.data), PICTURE, 'the picture is the same as before');
  assert.equal(b.image.data, a.image.data, 'the second boat is given the first one\'s pixels');
  assert.notEqual(b, a, 'but a texture of her own, so that one put away leaves the other');
  one.dispose();
  assert.equal(sum(b.image.data), PICTURE);
});
const PICTURE = 2827337396;
