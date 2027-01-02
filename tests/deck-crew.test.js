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
for (const file of ['simulation/tack-phase', 'crew-motion', 'deck-crew', 'cruiser-crew']) vm.runInContext(fs.readFileSync(path.resolve(__dirname, `../assets/${file}.js`), 'utf8'), scope);
const { SailingBoats: B, SailingCrewMotion: M, TackDeckCrew: C } = scope;
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), rad = Math.PI / 180;

function stage(id) {
  const model = B.get(id);
  const wheel = id === 'yacht' ? { position: { x: -3.93, y: 1.55, z: 0 }, userData: { radius: .6 } } : null;
  const winchHandles = wheel && [-1, 1].map(side => ({ side, mesh: { position: { x: -3.4, y: 1.425, z: 1.18 * side }, rotation: { y: 0 } } }));
  return { isYacht: true, helmWheel: wheel, winchHandles, model, mastX: model.mastX, rig: { boomY: model.boomY, boomLength: model.boomLength, mastTop: model.mastTop }, cockpitFor: () => model.cockpit, winchWork: { haul: 0, turn: 0 }, balances: [] };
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
function turn({ boat = 'dinghy', gybe = false, wind, trim = .85, difficulty, fps = 60 }, look) {
  const S = createSimulation(), P = S.physics;
  const env = { ...P.DEFAULT_ENV, boatId: boat, shelter: false, speed: wind, gusts: 0, waveHeight: .2, direction: 0, difficulty };
  delete env.waves;
  let angle = gybe ? 145 : 44;
  const course = () => (90 + angle) * rad;
  const s = S.createBoat(boat, { x: 0, y: -13000, theta: course(), vx: 3 * Math.cos(course()), vy: 3 * Math.sin(course()), crewPose: 2, sheet: P.sheetFromTrim(gybe ? .2 : trim, boat) }, env);
  const scene = stage(boat), from = Math.sign(s.crewSideBlend || 1);
  for (let i = 0; i < 26 * 60; i++) {
    if (i === 14 * 60) angle = -angle;
    const off = Math.atan2(Math.sin(course() - s.theta), Math.cos(course() - s.theta));
    S.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), trim: 0, crewPose: 2, crew: difficulty === 'hard' ? P.windwardCrewSide(s.wind) : undefined, difficulty, spinnaker: gybe, downwindType: gybe ? 'gennaker' : undefined }, env, 1 / 60);
    if (scene.jibWork) for (const handle of scene.winchHandles) handle.mesh.rotation.y -= handle.side * 8.5 / 60;
    // The picture is drawn from the state and never changes it.
    if (i % (60 / fps) === 0) look(draw(scene, i % 300 ? s : frozen(s), 1 / fps), s, i / 60 - 14, scene);
  }
  assert.ok(Math.abs(s.crewSideBlend) > .9 && !s.capsized, 'she came through the turn');
  return { s, scene, from };
}

const manoeuvres = [
  { wind: 5.7, difficulty: 'easy' }, { wind: 8, difficulty: 'hard' }, { gybe: true, wind: 8, difficulty: 'easy' }, { gybe: true, wind: 8, difficulty: 'hard' }, { gybe: true, wind: 8, difficulty: 'hard', fps: 20 },
  { wind: 6, trim: .75, difficulty: 'easy' }, { wind: 10, trim: .75, difficulty: 'easy' }, { wind: 10, difficulty: 'easy' }, { wind: 4, trim: .95, difficulty: 'hard' },
  { boat: 'yacht', gybe: true, wind: 10, trim: .75, difficulty: 'easy' }, { boat: 'yacht', gybe: true, wind: 4, trim: .75, difficulty: 'hard' },
  { boat: 'yacht', wind: 5.7, difficulty: 'easy' }, { boat: 'yacht', wind: 12, difficulty: 'hard' }, { boat: 'yacht', gybe: true, wind: 8, difficulty: 'easy' }, { boat: 'yacht', gybe: true, wind: 8, difficulty: 'hard', fps: 20 }
];
for (const way of manoeuvres) test(`the crew of the ${way.boat ? 'cruiser' : 'Racer'} cross like people in a ${way.gybe ? 'gybe' : 'tack'} at ${way.wind} m/s${way.trim ? `, trimmed to ${way.trim}` : ''}, on ${way.difficulty}${way.fps ? ` at ${way.fps} pictures a second` : ''}`, () => {
  const fps = way.fps || 60, most = {}, model = B.get(way.boat || 'dinghy'), c = model.cockpit, ground = C.KINDS[model.id].ground;
  const note = (what, v) => { assert.ok(Number.isFinite(v), what); most[what] = Math.max(most[what] || 0, v); };
  let last, clear = Infinity, floor = Infinity, apart = Infinity, bench = -Infinity;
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
      if (ground) for (const foot of q.feet) { floor = Math.min(floor, foot.y - c.floorY); bench = Math.max(bench, Math.min(ground(foot) + .05 - foot.y, Math.abs(foot.z) - .61)); }
      else for (const foot of q.feet) if (foot.x > c.minX && foot.x < c.maxX && Math.abs(foot.z) < c.halfWidth) floor = Math.min(floor, foot.y - c.floorY);
      for (const b of people.slice(i + 1)) apart = Math.min(apart, gap(q.chest, b.chest), gap(q.head, b.head));
    });
    last = people;
  });
  const told = JSON.stringify({ ...most, clear, floor, apart, bench });
  assert.ok(most.pelvis < 5 && most.chest < 7.5 && most.head < 8.5, `bodies are carried by legs: ${told}`);
  assert.ok(most.feet < 11 && most.hands < 12.5, `nothing jumps: ${told}`);
  assert.ok(most.bone < 1e-6, `limbs keep their length: ${told}`);
  assert.ok(clear > .15, `heads go under the boom: ${told}`);
  assert.ok(floor > .05, `boots stay on the floor: ${told}`);
  assert.ok(bench < .16, `and on top of the benches: ${told}`);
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

test('aboard the cruiser one casts off, one hauls in, and the helmsman stands at the wheel', () => {
  for (const difficulty of ['easy', 'hard']) {
    let turned = 0, away = 0, wheel = 0, most = 0, cast = Infinity;
    turn({ boat: 'yacht', wind: 8, difficulty }, (people, s, t, scene) => {
      const two = scene.deckCrew.people, lee = scene.deckCrew.tack.lee, at = side => scene.winchHandles.find(q => q.side === side).mesh;
      if (t > 1 && lee < 0) cast = Math.min(cast, gap(people[2].hands[0], at(-1).position), gap(people[2].hands[1], at(-1).position));
      if (scene.jibWork && two[1].work > .95 && two[1].since > 1.9) {
        const m = at(1), a = m.rotation.y, grip = { x: m.position.x + .25 * Math.cos(a), y: m.position.y + .10, z: m.position.z - .25 * Math.sin(a) };
        turned++; most = Math.max(most, Math.min(...people[1].hands.map(p => gap(p, grip))));
      }
      if (Math.abs(s.boom) < .05 && t > 1) { away++; for (const p of people[0].hands) wheel = Math.max(wheel, difficulty === 'easy' ? Math.abs(Math.hypot(p.y - 1.55, p.z) - .6) : 0); }
    });
    assert.ok(turned > 60, `the jib comes home on the handle: ${turned}`);
    assert.ok(most < .05, `the hand stays on the handle all the way round: ${most}`);
    assert.ok(cast < .25, `somebody stands at the old winch before the boom comes over: ${cast}`);
    assert.ok(away > 5 && wheel < .08, `both hands on the rim: ${wheel}`);
  }
});

test('sent in again on the way out, nobody goes past the last place', () => {
  for (const id of ['dinghy', 'yacht']) {
    const scene = stage(id), S = createSimulation(), P = S.physics, env = { ...P.DEFAULT_ENV, boatId: id, shelter: false, speed: 9, waveHeight: .1, difficulty: 'hard' };
    delete env.waves;
    const s = S.createBoat(id, { x: 0, y: -13000, theta: 2.3, vx: -2, vy: 2.2, crewPose: 1 }, env);
    let farthest = 0;
    for (let i = 0; i < 900; i++) {
      S.stepBoat(s, { steer: 0, trim: 0, crew: Math.floor(i / 47) % 2 ? 1 : -1, crewPose: 1 + Math.floor(i / 31) % 3 }, env, 1 / 60);
      // The bow keeps passing through the wind.
      const seen = Object.create(s, { wind: { value: { ...s.wind, twa: .2 * Math.sin(i / 9) } }, omega: { value: -.3 * Math.cos(i / 9) } });
      draw(scene, seen, 1 / 60);
      for (const one of scene.deckCrew.people) farthest = Math.max(farthest, one.degree, 4 - one.degree, 2 + Math.abs(one.side));
    }
    assert.ok(farthest <= 3 + 1e-9, `${id}: ${farthest}`);
  }
});

test('at rest aboard the cruiser no boot is down in a bench', () => {
  for (const crew of [-1, 1]) for (const crewPose of [0, 1, 2, 3]) {
    const scene = stage('yacht'), S = createSimulation(), env = { ...S.physics.DEFAULT_ENV, boatId: 'yacht', shelter: false, speed: 6, waveHeight: .1, difficulty: 'hard' };
    delete env.waves;
    const s = S.createBoat('yacht', { x: 0, y: -13000, theta: 2.3, vx: -2, vy: 2.2, crewPose }, env);
    let people;
    for (let i = 0; i < 600; i++) { S.stepBoat(s, { steer: 0, trim: 0, crew, crewPose }, env, 1 / 60); people = draw(scene, s, 1 / 60); }
    people.forEach((q, i) => q.feet.forEach(foot => {
      const under = C.KINDS.yacht.ground(foot) + .05 - foot.y;
      assert.ok(under < .01 || Math.abs(foot.z) < .62, `pose ${crewPose}, sailor ${i}: ${JSON.stringify(foot)}`);
    }));
  }
});

test('with no sail forward nobody runs to the winches', () => {
  const scene = stage('yacht'), S = createSimulation(), P = S.physics, env = { ...P.DEFAULT_ENV, boatId: 'yacht', shelter: false, speed: 6, waveHeight: .1, difficulty: 'easy' };
  delete env.waves;
  const s = S.createBoat('yacht', { x: 0, y: -13000, theta: 2.3, vx: -2, vy: 2.2 }, env);
  for (let i = 0; i < 900; i++) {
    S.stepBoat(s, { steer: i > 300 ? .8 : 0, trim: 0 }, env, 1 / 60);
    s.sailSet = { main: 0, jib: 0, mainDown: true, jibDown: true };
    draw(scene, s, 1 / 60);
    assert.ok(!scene.jibWork && !(scene.deckCrew.people[1].work > 0) && !(scene.deckCrew.people[2].work > 0), `they stay seated at ${i}`);
  }
});

test('the same tack looks the same every time, and other boats are left alone', () => {
  const run = () => { const all = []; turn(manoeuvres[1], (people, s, t) => { if (t > 0 && t < 4) all.push(people.map(q => [q.head, q.hands])); }); return JSON.stringify(all); };
  assert.equal(run(), run());
  const scene = stage('laser'), S = createSimulation(), env = { ...S.physics.DEFAULT_ENV, boatId: 'laser', shelter: false, speed: 7 };
  const s = S.createBoat('laser', { x: 0, y: -13000, theta: 2.3 }, env);
  S.stepBoat(s, { steer: 0, trim: 0 }, env, 1 / 60);
  assert.equal(C.follow(scene, s, s.crewJoints), s.crewJoints);
  assert.equal(C.own(scene, s, 0), s);
  assert.equal(scene.deckCrew, undefined);
});
