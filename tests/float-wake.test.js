'use strict';
// The seaplane's floats in the shared wake (assets/float-wake.js).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const scope = {};
require('../assets/simulation/air.js')(scope); require('../assets/simulation/air-seaplane.js')(scope);
globalThis.TackAir = scope.TackAir;
require('../assets/float-wake.js');
const F = globalThis.TackFloatWake, card = scope.TackSeaplane.CARD, f = card.floats;

const water = { actors: new Map(), pathAt: () => null, recordPath: (fx, s) => fx.path.unshift({ x: s.x, y: s.y, t: s.time }) };
const scene = { hullWater: water };
const craft = (x, wet) => ({ active: true, state: { card, x, y: 0, z: 1.45, q: [1, 0, 0, 0], vx: 10, vy: 0,
  floatWet: wet ? [-1, 1].map(side => ({ side, y: side * f.y, length: 3, x: .5, beam: f.width, draft: .2 })) : [] } });

test('switched off, as it is until the owner says yes, nothing is added', () => {
  assert.equal(F.on, false);
  assert.equal(F.show(scene, 1, craft(0, true)), null);
});

test('no craft with floats, nothing added', () => {
  F.on = true;
  assert.equal(F.show(scene, 1, { active: false }), null);
  assert.equal(F.show(scene, 1, { active: true, state: {} }), null);
  assert.equal(F.among(water, null), water);
});

test('two hulls of the floats\' own measures lay a wake while wet, and none in the air', () => {
  let hull, bands = [];
  const map = { drift: { x: 0, z: 0 }, band: rows => bands.push(rows) };
  for (let i = 0; i < 20; i++) { hull = F.show(scene, i / 10, craft(i, true)); hull.actor.craft.effects.lay(map, hull.actor, hull.fx.state, hull.fx); }
  assert.deepEqual(hull.actor.model.hullOffsets, [-f.y, f.y]);
  assert.equal(hull.actor.model.hullBeam, f.width);
  assert.ok(bands.length > 30, 'two strips a picture');
  assert.ok(bands.flat().every(r => [r.a.x, r.a.z, r.b.x, r.b.z, ...r.amount].every(Number.isFinite)));
  assert.ok(F.among(water, hull).actors.has('floats'));
  const before = bands.length;
  for (let i = 20; i < 50; i++) { hull = F.show(scene, i / 10, craft(i, false)); hull.actor.craft.effects.lay(map, hull.actor, hull.fx.state, hull.fx); }
  assert.equal(bands.length, before);
  assert.equal(hull.fx.recovering, true);
});
