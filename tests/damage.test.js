'use strict';
// The shared damage rules (assets/simulation/damage.js): which blow gives which
// stage, for every craft from its own card, and wreckage that stays finite.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const scope = {};
require('../assets/simulation/boat-cards')(scope);
require('../assets/simulation/damage')(scope);
const D = scope.TackDamage;
const sim = require('../assets/simulation/node').createSimulation();

test('every boat gets a class from her own card', () => {
  for (const c of sim.profiles.ALL) assert.ok(D.CLASSES[D.classOf(c)], c.id);
  const of = id => D.classOf(sim.profiles.get(id));
  assert.deepEqual(['speedboat', 'mahogni', 'rib', 'gummi', 'jetski', 'faaborg3', 'laser', 'windsurfer'].map(of),
    ['motor', 'motor', 'inflatable', 'inflatable', 'jetski', 'big', 'sail', 'sail']);
  assert.equal(D.classOf({ kind: 'air', type: 'helicopter' }), 'helicopter');
});

test('a motor boat: nothing, scratches, a hole, fire', () => {
  const blow = (speed, more) => D.stageFor('motor', { speed, target: 'quay', mass: 2000, ...more });
  assert.deepEqual([1, 2, 5, 10].map(v => blow(v)), [0, 1, 2, 3]);
  assert.ok(blow(5, { soft: true }) < blow(5), 'a fender takes some of it');
  assert.ok(blow(10, { target: 'buoy' }) < 3, 'a buoy is not a quay');
});

test('a helicopter: hard landing, broken rotor, torn apart', () => {
  assert.equal(D.airStage('helicopter', { speed: 2, sink: 1.6 }), 1);
  assert.equal(D.airStage('helicopter', { speed: 1, sink: .4 }), 0);
  assert.equal(D.airStage('helicopter', { speed: 6, crashed: true }), 2);
  assert.equal(D.airStage('helicopter', { speed: 3, crashed: true, broken: true }), 2);
  assert.equal(D.airStage('helicopter', { speed: 20, crashed: true }), 3);
});

test('blades are never broken on a craft that has not crashed', () => {
  const flying = { crashed: null };
  D.breakBlades(flying);
  assert.ok(!flying.broken);
  const down = { crashed: 'for hårdt ned' };
  D.breakBlades(down);
  assert.equal(down.broken, true);
  // The view has no other way to set it, and it leaves the rotor to the physics.
  const view = require('node:fs').readFileSync(require.resolve('../assets/damage-view'), 'utf8');
  assert.doesNotMatch(view, /\.broken\s*=|rotorSpeed\s*[*+-]?=/);
});

test('damage only gets worse; fire needs fuel, a hard blow and no water', () => {
  const card = sim.profiles.get('speedboat'), d = D.create(card);
  assert.equal(D.hit(d, 2, { target: 'quay' }), 2);
  assert.equal(D.hit(d, 1, {}), 0);
  assert.ok(d.fate === 'sink' && !d.fire);
  assert.equal(D.hit(d, 3, { target: 'quay' }), 3);
  assert.ok(d.fire);
  const wet = D.create({ kind: 'air', type: 'helicopter', engine: {} });
  D.hit(wet, 3, { target: 'water' });
  assert.ok(!wet.fire);
  assert.ok(!D.create(sim.profiles.get('laser')).fuel);
  for (let i = 0; i < 60 * 160; i++) D.step(d, 1 / 60);
  assert.equal(d.flood, 1);
  assert.ok(!d.fire, 'the sea puts the fire out');
});

test('wreckage is capped, stays finite, floats or sinks, and is cleared away', () => {
  const list = [], world = { water: () => 0, ground: x => x > 20 ? 1 : null };
  for (let i = 0; i < 100; i++) D.addPart(list, { x: i % 30, z: 3, vx: 5, vy: -3, vz: 6, wx: 4, floats: i % 2 === 0 });
  assert.equal(list.length, D.MAX_PARTS);
  for (let i = 0; i < 60 * 15; i++) D.stepParts(list, world, 1 / 60, i / 60, [6, 2]);
  for (const p of list) for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'rx']) assert.ok(Number.isFinite(p[k]), k);
  const atSea = list.filter(p => p.x <= 20);
  for (const p of atSea) assert.ok(p.floats ? Math.abs(p.z) < .5 : p.z < -1, `${p.floats} ${p.z}`);
  for (let i = 0; i < 60 * 30; i++) D.stepParts(list, world, 1 / 60, 15 + i / 60, [6, 2]);
  assert.equal(list.length, 0);
});

test('what becomes of her follows her class and weight', () => {
  const fate = (id, stage) => { const c = sim.profiles.get(id); return D.fateFor(D.classOf(c), stage, c); };
  assert.deepEqual([fate('laser', 2), fate('laser', 3), fate('yacht', 3), fate('rib', 3), fate('jetski', 2), fate('speedboat', 2), fate('faaborg3', 3)],
    [null, 'capsize', 'sink', 'flip', 'roll', 'sink', null]);
  assert.equal(D.airStage('seaplane', { speed: 30, crashed: true, target: 'water' }), 2);
  assert.equal(D.airStage('seaplane', { speed: 30, crashed: true, target: 'house' }), 3);
  assert.equal(D.airStage('helicopter', { speed: 14, crashed: true, target: 'water' }), 2, 'a ditching mostly leaves her whole');
});

test('a holed boat stays up for minutes, not seconds', () => {
  const d = D.create(sim.profiles.get('speedboat'));
  D.hit(d, 2, { target: 'quay' });
  for (let i = 0; i < 60 * 60; i++) D.step(d, 1 / 60);
  assert.ok(d.flood > .3 && d.flood < .5, 'after a minute ' + d.flood);
});

test('wreckage stops at what is solid', () => {
  const list = [], world = { water: () => 0, ground: () => null, solid: x => x > 5 };
  D.addPart(list, { x: 0, z: 3, vx: 20, vz: 5 });
  for (let i = 0; i < 600; i++) D.stepParts(list, world, 1 / 60, i / 60);
  assert.ok(list[0].x <= 5, String(list[0].x));
  assert.ok(list[0].hits > 0);
});

test('damage can be turned off and on', () => {
  D.setEnabled(false); assert.equal(D.enabled(), false);
  D.setEnabled(true); assert.equal(D.enabled(), true);
});
