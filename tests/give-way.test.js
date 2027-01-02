'use strict';
// "Du skal vige": the line the player gets when the racing rules say that he
// must keep clear of another boat, and of whom, why and what to do.
const test = require('node:test'), assert = require('node:assert/strict');
const G = require('../assets/give-way.js'), R = require('../assets/race-rules.js');

const D = Math.PI / 180, N = 90 * D;                 // wind from the north
const sail = (x, y, deg, speed = 3) => ({ x, y, theta: deg * D, vx: Math.cos(deg * D) * speed, vy: Math.sin(deg * D) * speed, boom: 0 });
const PORT_UP = 45, STARBOARD_UP = 135;              // close-hauled headings in this wind
const me = state => ({ state, length: 4.2 });
const other = (state, name = 'Bølge', length = 4.2) => ({ id: 'rival1', name, state, length });

test('on port he keeps clear of a boat on starboard, and is told so with rule and act', () => {
  // Tracks cross at (10, 10); the starboard boat gets there first.
  const found = G.advice(me(sail(0, 0, PORT_UP)), [other(sail(19, 1, STARBOARD_UP))], { windFrom: N });
  assert.ok(found);
  assert.equal(found.rule, '10');
  assert.equal(found.id, 'rival1');
  assert.match(found.text, /^Vig for Bølge: Bølge er på styrbord halse, du på bagbord \(regel 10\)\. (Fald af|Vend)\.$/);
});

test('with the right of way he is told nothing', () => {
  const found = G.advice(me(sail(19, 1, STARBOARD_UP)), [other(sail(0, 0, PORT_UP))], { windFrom: N });
  assert.equal(found, null);
});

test('to windward of an overlapped boat on the same tack: rule 11, luff', () => {
  // Side by side on port, he to windward and converging on her.
  const found = G.advice(me(sail(-1.5, 1.5, PORT_UP - 4)), [other(sail(0, 0, PORT_UP))], { windFrom: N });
  assert.ok(found);
  assert.equal(found.rule, '11');
  assert.match(found.text, /^Vig for Bølge: du ligger til luv \(regel 11\)\. Luf op\.$/);
});

test('far off, or long before they would meet, he is told nothing yet', () => {
  assert.equal(G.advice(me(sail(0, 0, PORT_UP)), [other(sail(60, 0, STARBOARD_UP))], { windFrom: N }), null);
  // The same crossing at a walking pace: more than ten seconds off.
  assert.equal(G.advice(me(sail(0, 0, PORT_UP, .4)), [other(sail(19, 1, STARBOARD_UP, .4))], { windFrom: N }), null);
});

test('the nearest in time is the one he is told of, by name', () => {
  const soon = { ...other(sail(19, 1, STARBOARD_UP), 'Måge'), id: 'rival2' };
  const later = other(sail(29, 1, STARBOARD_UP), 'Bølge');
  const found = G.advice(me(sail(0, 0, PORT_UP)), [later, soon], { windFrom: N });
  assert.equal(found.id, 'rival2');
  assert.match(found.text, /^Vig for Måge:/);
});

test('he is told in good time: a crossing the umpire finds just clear still counts', () => {
  // Port crosses ahead of starboard with a little less room than the
  // rules ask plus a quarter length.
  const port = sail(0, 0, PORT_UP), starboard = sail(21, -1, STARBOARD_UP);
  const umpire = R.rightOfWay(G.pose(port, 4.2, N), G.pose(starboard, 4.2, N), { windFrom: N });
  const helm = R.rightOfWay(G.pose(port, 4.2, N), G.pose(starboard, 4.2, N), { windFrom: N, extra: .25 });
  assert.equal(umpire.keepClear, 'a');
  assert.ok(helm.margin < umpire.margin, 'more room is asked with extra');
  assert.ok(helm.margin - umpire.margin > -1.06 && helm.margin - umpire.margin < -1.04, 'a quarter of 4.2 m');
});

test('the umpire is unchanged without extra', () => {
  const a = G.pose(sail(0, 0, PORT_UP), 4.2, N), b = G.pose(sail(19, 1, STARBOARD_UP), 4.2, N);
  assert.deepEqual(R.rightOfWay(a, b, { windFrom: N }).margin, R.rightOfWay(a, b, { windFrom: N, extra: 0 }).margin);
  assert.deepEqual(R.rightOfWay(a, b, { windFrom: N }).margin, R.rightOfWay(a, b, { windFrom: N, extra: 'x' }).margin);
});

test('by a mark to round the outside boat gives room (rule 18); at a start mark rule 11 stands', () => {
  // Both running down to a mark on starboard, overlapped; he is outside, she inside.
  const inside = sail(0, 0, 225, 3), outside = sail(-1.4, 1.4, 225, 3);
  const at = role => [{ x: -9, y: -11, role }];
  const found = G.advice(me(outside), [other(inside)], { windFrom: N, marks: at('leeward') });
  assert.equal(found?.rule, '18');
  assert.match(found.text, /Bølge har ret til plads ved mærket \(regel 18\)/);
  const start = G.advice(me(outside), [other(inside)], { windFrom: N, marks: at('start') });
  assert.notEqual(start?.rule, '18');
});

test('every rule the player may have to keep clear by has a reason in Danish', () => {
  for (const rule of ['10', '11', '12', '13', '18']) assert.match(G.WHY[rule]('Bølge'), /\S/, rule);
  for (const act of ['luff', 'bear-away', 'tack', 'slow']) assert.ok(G.DO[act], act);
});

test('in the game: the arrow stands over the boat to keep clear of, and a fault never stops the game', () => {
  // A stand-in for the page: the simulation, the computer boats and a scene.
  class Node3 { constructor() { this.children = []; this.position = { set: (x, y, z) => Object.assign(this.position, { x, y, z }) }; this.rotation = {}; this.scale = { setScalar: v => { this.scale.v = v; } }; this.visible = true; }
    add(c) { this.children.push(c); c.parent = this; } }
  const T = { Group: Node3, Mesh: Node3, MeshBasicMaterial: class {}, ConeGeometry: class {}, CylinderGeometry: class {} };
  const world = { T, scene: new Node3(), modelFor: () => ({ mastHeight: 6 }) };
  const wind = { vx: 0, vy: -5 };                    // from the north
  const saved = { TackSimulation: globalThis.TackSimulation, TackRivalView: globalThis.TackRivalView, TackCrashLog: globalThis.TackCrashLog };
  const logged = [];
  try {
    globalThis.TackSimulation = { profiles: { get: id => ({ length: 4.2, kind: id === 'ferry' ? 'motor' : 'dinghy' }) }, physics: { windForState: () => wind } };
    globalThis.TackRivalView = { fleet: { boats: new Map([['rival1', { ...sail(19, 1, STARBOARD_UP), boatId: 'laser' }]]), players: [{ id: 'rival1', name: 'Bølge' }] } };
    globalThis.TackCrashLog = { record: (...args) => logged.push(args) };
    const found = G.update(world, { ...sail(0, 0, PORT_UP), boatId: 'laser' }, {}, { now: 1 });
    assert.equal(found?.rule, '10');
    const arrow = world.scene.children[0];
    assert.ok(arrow.visible);
    assert.deepEqual([arrow.position.x, arrow.position.z], [19, -1]);
    // A motor boat is not sailed by these rules.
    assert.equal(G.update(world, { ...sail(0, 0, PORT_UP), boatId: 'ferry' }, {}, { now: 2 }), null);
    assert.equal(arrow.visible, false);
    // A broken page: logged once, nothing thrown.
    globalThis.TackSimulation.physics.windForState = () => { throw new Error('broken'); };
    assert.doesNotThrow(() => G.update(world, { ...sail(0, 0, PORT_UP), boatId: 'laser' }, {}, { now: 3 }));
    assert.equal(logged.length, 1);
    assert.equal(logged[0][2].part, 'Du skal vige');
  } finally { Object.assign(globalThis, saved); }
});
