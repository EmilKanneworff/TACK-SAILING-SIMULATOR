'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createSimulation } = require('../assets/simulation/node');
const scope = vm.createContext({});
require('../assets/simulation/boats')(scope);
scope.SailPhysics = createSimulation().physics;
for (const file of ['crew-motion', 'deck-crew']) vm.runInContext(fs.readFileSync(path.resolve(__dirname, `../assets/${file}.js`), 'utf8'), scope);
const { SailingBoats: B, SailingCrewMotion: M, TackDeckCrew: C } = scope;
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), rad = Math.PI / 180;

function stage(id) {
  const model = B.get(id);
  return { isYacht: true, model, mastX: model.mastX, rig: { boomY: model.boomY, boomLength: model.boomLength, mastTop: model.mastTop }, cockpitFor: () => model.cockpit, winchWork: { haul: 0, turn: 0 }, balances: [] };
}
const frozen = value => {
  if (!value || typeof value !== 'object' || ArrayBuffer.isView(value) || Object.isFrozen(value)) return value;
  const copy = Array.isArray(value) ? value.map(frozen) : Object.fromEntries(Object.entries(value).map(([key, v]) => [key, frozen(v)]));
  return Object.freeze(copy);
};
// The four as they are drawn for one state of the boat.
function draw(scene, s, dt) {
  const m = scene.model;
  scene.racerTillerTip = { x: m.cockpit.minX + .1 + 1.02 * Math.cos(s.rudder), y: m.deckY + .28, z: -1.02 * Math.sin(s.rudder) };
  const shown = C.follow(scene, s, s.crewJoints);
  return shown.members.map((seat, i) => {
    const o = C.own(scene, s, i);
    scene.balances[i] = M.balance(scene.balances[i], o, dt, null, seat.cg);
    return M.pose(scene, seat, o, i, scene.balances[i]);
  });
}
// Sail through a tack or a gybe and look at every picture on the way.
function turn({ gybe = false, wind, difficulty, fps = 60 }, look) {
  const S = createSimulation(), P = S.physics;
  const env = { ...P.DEFAULT_ENV, boatId: 'dinghy', shelter: false, speed: wind, gusts: 0, waveHeight: .2, direction: 0, difficulty };
  delete env.waves;
  let angle = gybe ? 145 : 44;
  const course = () => (90 + angle) * rad;
  const s = S.createBoat('dinghy', { x: 0, y: -13000, theta: course(), vx: 3 * Math.cos(course()), vy: 3 * Math.sin(course()), crewPose: 2, sheet: P.sheetFromTrim(gybe ? .2 : .85, 'dinghy') }, env);
  const scene = stage('dinghy'), from = Math.sign(s.crewSideBlend || 1);
  for (let i = 0; i < 26 * 60; i++) {
    if (i === 14 * 60) angle = -angle;
    const off = Math.atan2(Math.sin(course() - s.theta), Math.cos(course() - s.theta));
    S.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), trim: 0, crewPose: 2, crew: difficulty === 'hard' ? P.windwardCrewSide(s.wind) : undefined, difficulty, spinnaker: gybe, downwindType: gybe ? 'gennaker' : undefined }, env, 1 / 60);
    // The picture is drawn from the state and never changes it.
    if (i % (60 / fps) === 0) look(draw(scene, i % 300 ? s : frozen(s), 1 / fps), s, i / 60 - 14, scene);
  }
  assert.ok(Math.abs(s.crewSideBlend) > .9 && !s.capsized, 'she came through the turn');
  return { s, scene, from };
}

const manoeuvres = [
  { wind: 5.7, difficulty: 'easy' }, { wind: 8, difficulty: 'hard' }, { gybe: true, wind: 8, difficulty: 'easy' }, { gybe: true, wind: 8, difficulty: 'hard' }, { gybe: true, wind: 8, difficulty: 'hard', fps: 20 }
];
for (const way of manoeuvres) test(`the Racer's crew cross like people in a ${way.gybe ? 'gybe' : 'tack'} at ${way.wind} m/s on ${way.difficulty}${way.fps ? ` at ${way.fps} pictures a second` : ''}`, () => {
  const fps = way.fps || 60, most = {}, model = B.get('dinghy'), c = model.cockpit;
  const note = (what, v) => { assert.ok(Number.isFinite(v), what); most[what] = Math.max(most[what] || 0, v); };
  let last, clear = Infinity, floor = Infinity, apart = Infinity;
  turn(way, (people, s, t) => {
    if (t < -2) return void (last = people);
    people.forEach((q, i) => {
      const p = last[i];
      for (const key of ['pelvis', 'chest', 'head']) note(key, gap(q[key], p[key]) * fps);
      // Aft and forward change places as somebody turns round.
      for (const set of [['hips', 'knees', 'feet'], ['shoulders', 'elbows', 'hands']]) {
        const jump = swap => Math.max(...set.flatMap(key => [0, 1].map(n => gap(q[key][n], p[key][swap ? 1 - n : n]))));
        note(set[2], Math.min(jump(false), jump(true)) * fps);
      }
      for (const [a, b, length] of [['hips', 'knees', .47], ['knees', 'feet', .47], ['shoulders', 'elbows', .32], ['elbows', 'hands', .31]])
        for (const n of [0, 1]) note('bone', Math.abs(gap(q[a][n], q[b][n]) - length));
      clear = Math.min(clear, B.boomDistance(model, s.boom, q.head));
      for (const foot of q.feet) if (foot.x > c.minX && foot.x < c.maxX && Math.abs(foot.z) < c.halfWidth) floor = Math.min(floor, foot.y - c.floorY);
      for (const b of people.slice(i + 1)) apart = Math.min(apart, gap(q.chest, b.chest), gap(q.head, b.head));
    });
    last = people;
  });
  const told = JSON.stringify({ ...most, clear, floor, apart });
  assert.ok(most.pelvis < 5 && most.chest < 7 && most.head < 8.5, `bodies are carried by legs: ${told}`);
  assert.ok(most.feet < 11 && most.hands < 12.5, `nothing jumps: ${told}`);
  assert.ok(most.bone < 1e-6, `limbs keep their length: ${told}`);
  assert.ok(clear > .15, `heads go under the boom: ${told}`);
  assert.ok(floor > .05, `boots stay on the floor: ${told}`);
  assert.ok(apart > .22, `nobody goes through another: ${told}`);
});

test('once across they are where the physics has them, and a pause holds them still', () => {
  const { s, scene } = turn(manoeuvres[0], () => {});
  assert.equal(C.follow(scene, s, s.crewJoints), s.crewJoints);
  const seen = people => JSON.stringify(people.map(q => [q.pelvis, q.chest, q.head, q.hands, q.feet, q.knees, q.elbows]), (key, v) => typeof v === 'number' ? +v.toFixed(9) : v);
  const again = [];
  let held;
  turn(manoeuvres[0], (people, state, t, at) => {
    if (Math.abs(t - 3) > 1e-6) return;
    held = seen(people);
    // The picture is drawn again and again, but no time goes by.
    for (let i = 0; i < 5; i++) again.push(seen(draw(at, state, 0)));
  });
  assert.ok(held);
  again.forEach(one => assert.equal(one, held));
});

test('the same tack looks the same every time, and other boats are left alone', () => {
  const run = () => { const all = []; turn(manoeuvres[1], (people, s, t) => { if (t > 0 && t < 4) all.push(people.map(q => [q.head, q.hands])); }); return JSON.stringify(all); };
  assert.equal(run(), run());
  const scene = stage('yacht'), S = createSimulation(), env = { ...S.physics.DEFAULT_ENV, boatId: 'yacht', shelter: false, speed: 7 };
  const s = S.createBoat('yacht', { x: 0, y: -13000, theta: 2.3 }, env);
  S.stepBoat(s, { steer: 0, trim: 0 }, env, 1 / 60);
  assert.equal(C.follow(scene, s, s.crewJoints), s.crewJoints);
  assert.equal(C.own(scene, s, 0), s);
  assert.equal(scene.deckCrew, undefined);
});
