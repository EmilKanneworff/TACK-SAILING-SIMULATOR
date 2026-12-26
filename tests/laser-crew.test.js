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
for (const file of ['crew-motion', 'laser-crew']) vm.runInContext(fs.readFileSync(path.resolve(__dirname, `../assets/${file}.js`), 'utf8'), scope);
const { SailingBoats: B, SailingCrewMotion: M, TackLaserCrew: C } = scope;
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), rad = Math.PI / 180, R = 0, L = 1;
const less = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

const model = B.get('laser');
const stage = () => ({ laserDetailed: true, model, mastX: model.mastX, rig: { boomY: model.boomY, boomLength: model.boomLength, foot: model.sailFoot ?? 2.67 * Math.sqrt(model.sailArea / 7.06), mastTop: 6.2 },
  sheetLead: { position: { x: -.14, y: .275, z: 0 } }, crewBalance: null });
const frozen = value => {
  if (!value || typeof value !== 'object' || ArrayBuffer.isView(value) || Object.isFrozen(value)) return value;
  const copy = Array.isArray(value) ? value.map(frozen) : Object.fromEntries(Object.entries(value).map(([key, v]) => [key, frozen(v)]));
  return Object.freeze(copy);
};
function draw(scene, s, dt) {
  const body = s.crewJoints;
  scene.crewBalance = M.balance(scene.crewBalance, s, dt, null, body.cg);
  return M.pose(scene, body, s, 0, scene.crewBalance);
}
// The way his chest points: ahead is +x.
const front = q => { const f = cross(less(q.chest, q.pelvis), less(q.shoulders[R], q.shoulders[L])), l = Math.hypot(f.x, f.y, f.z); return { x: f.x / l, y: f.y / l, z: f.z / l }; };
// Sail through a tack or a gybe, from starboard or from port, and look at every picture.
function turn({ gybe = false, from = 1, wind, pose = 2, difficulty = 'easy', fps = 60, haul = true }, look) {
  const S = createSimulation(), P = S.physics;
  const env = { ...P.DEFAULT_ENV, boatId: 'laser', shelter: false, speed: wind, gusts: 0, waveHeight: .1, direction: 0, difficulty };
  delete env.waves;
  let angle = from * (gybe ? 150 : 44);
  const course = () => (90 + angle) * rad;
  const s = S.createBoat('laser', { x: 0, y: -13000, theta: course(), vx: 2 * Math.cos(course()), vy: 2 * Math.sin(course()), crewPose: pose, sheet: P.sheetFromTrim(gybe ? .2 : .9, 'laser') }, env);
  const scene = stage(), was = Math.sign(s.crewSideBlend || 1);
  for (let i = 0; i < 24 * 60; i++) {
    const t = i / 60 - 12;
    if (i === 12 * 60) angle = -angle;
    const off = Math.atan2(Math.sin(course() - s.theta), Math.cos(course() - s.theta));
    S.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), trim: !gybe && haul && t > .8 && t < 2.4 ? -1 : !gybe && haul && t > 4 && t < 6 ? 1 : 0, crewPose: pose, difficulty }, env, 1 / 60);
    assert.ok(!s.capsized, 'she stays upright');
    if (i % (60 / fps) === 0) look(draw(scene, i % 300 ? s : frozen(s), 1 / fps), s, t, scene);
  }
  assert.ok(s.crewSideBlend * was < -.9, 'he came over to the other side');
  return { s, scene, was };
}

const manoeuvres = [
  { wind: 3 }, { wind: 3, from: -1 }, { wind: 6, pose: 3 }, { wind: 6, pose: 3, from: -1 }, { wind: 5, fps: 20 },
  { gybe: true, wind: 4 }, { gybe: true, wind: 4, from: -1 }, { gybe: true, wind: 4, fps: 20 }
];
for (const way of manoeuvres) test(`the Laser sailor crosses like a person in a ${way.gybe ? 'gybe' : 'tack'} at ${way.wind} m/s from ${way.from === -1 ? 'port' : 'starboard'}${way.fps ? ` at ${way.fps} pictures a second` : ''}`, () => {
  const fps = way.fps || 60, most = {}, note = (what, v) => { assert.ok(Number.isFinite(v), what); most[what] = Math.max(most[what] || 0, v); };
  let last, clear = Infinity, ahead = Infinity, floor = Infinity, swaps = 0, seated = Infinity;
  const steps = [[], []];
  const { was } = turn(way, (q, s, t) => {
    if (t < -2) return void (last = q);
    for (const key of ['pelvis', 'chest', 'head']) note(key, gap(q[key], last[key]) * fps);
    // Right stays right: no hand or foot ever turns into the other one.
    for (const key of ['hips', 'knees', 'feet', 'shoulders', 'elbows', 'hands']) for (const n of [R, L]) note(key, gap(q[key][n], last[key][n]) * fps);
    for (const [a, b, length] of [['hips', 'knees', .47], ['knees', 'feet', .47], ['shoulders', 'elbows', .32], ['elbows', 'hands', .31]])
      for (const n of [R, L]) note('bone', Math.abs(gap(q[a][n], q[b][n]) - length));
    clear = Math.min(clear, B.boomDistance(model, s.boom, q.head));
    ahead = Math.min(ahead, front(q).x);
    for (const n of [R, L]) {
      if (Math.abs(q.feet[n].z) < model.cockpit.halfWidth) floor = Math.min(floor, q.feet[n].y - model.cockpit.floorY);
      if (t > 0) steps[n].push({ t, at: q.feet[n] });
    }
    const at = M.massCentre(q);
    note('side', Math.abs(at.z - q.cg.z)); note('short', Math.max(...q.reach));
    if (q.roles[0] !== last.roles[0]) { swaps++; seated = Math.abs(s.crewSideBlend); }
    last = q;
  });
  // When each foot is half way to its new place.
  const crossed = steps.map(way => way.find(p => gap(p.at, way[0].at) > gap(p.at, way.at(-1).at)).t);
  const told = JSON.stringify({ ...most, clear, ahead, floor, swaps, seated, crossed });
  assert.ok(most.pelvis < 3 && most.chest < 4.5 && most.head < 6, `the body is carried by legs: ${told}`);
  assert.ok(most.feet < 6 && most.knees < 6 && most.hands < 5.5 && most.elbows < 10, `nothing jumps: ${told}`);
  assert.ok(most.bone < 1e-6, `limbs keep their length: ${told}`);
  assert.ok(clear > .10, `the head goes under the boom: ${told}`);
  assert.ok(ahead > -.05, `the face is never turned aft: ${told}`);
  assert.ok(floor > .03, `boots stay on the floor: ${told}`);
  assert.ok(most.side < .16, `the drawn weight is near the calculated one: ${told}`);
  // On the starboard side the left foot and the left hand are aft.
  const after = was > 0 ? L : R;
  assert.ok(crossed[after] < crossed[1 - after], `the after foot goes first: ${told}`);
  assert.equal(last.roles[0], 1 - after, told);
  assert.ok(swaps === 1 && seated > .94, `the hands change once, and only when he sits: ${told}`);
});

test('the tiller and the sheet always have a hand, and a pause holds him still', () => {
  const seen = q => JSON.stringify([q.pelvis, q.chest, q.head, q.hands, q.feet, q.knees, q.elbows, q.roles]);
  let looks = 0, both = 0;
  turn({ wind: 5 }, (q, s, t, scene) => {
    assert.ok([R, L].includes(q.roles[0]) && [R, L].includes(q.roles[1]));
    if (q.roles[0] === q.roles[1]) both++;
    if (Math.abs(t % 1) > 1e-6 || t < 0) return;
    const held = seen(q);
    for (let i = 0; i < 3; i++) assert.equal(seen(draw(scene, s, 0)), held);
    looks++;
  });
  assert.ok(looks > 8);
  // While the hands change one of them has both, and never for long.
  assert.ok(both > 5 && both < C.SWAP * 60, String(both));
});

test('after a capsize he is where the physics has him, turned the right way', () => {
  const S = createSimulation(), P = S.physics, env = { ...P.DEFAULT_ENV, boatId: 'laser', shelter: false, speed: 7, gusts: 0, waveHeight: .15, direction: 0, difficulty: 'easy' };
  delete env.waves;
  for (const side of [-1, 1]) {
    const theta = (90 + 60 * side) * rad, s = S.createBoat('laser', { x: 0, y: -13000, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta), crewPose: 2, sheet: P.sheetFromTrim(.8, 'laser') }, env), scene = stage();
    let last, wet = 0, jump = 0, off = 0, since = 9, aboard = 0;
    for (let i = 0; i < 16 * 60; i++) {
      if (i === 6 * 60) s.heel = -1.75 * side;
      S.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, difficulty: 'easy' }, env, 1 / 60);
      S.recovery.update(s, env, i * 1000 / 60);
      const q = draw(scene, s, 1 / 60), drift = !!(s.capsized || s.recovering || s.crewJoints.overboard);
      since = !last || drift !== !!last.adrift ? 0 : since + 1 / 60;
      assert.equal(!!q.adrift, drift);
      if (drift) {
        wet++;
        if (since > .5) {
          // The same body, with right and left put right.
          for (const key of ['hands', 'feet']) off = Math.max(off, Math.min(gap(q[key][0], s.crewJoints[key][0]) + gap(q[key][1], s.crewJoints[key][1]), gap(q[key][0], s.crewJoints[key][1]) + gap(q[key][1], s.crewJoints[key][0])));
        }
        assert.equal(C.grasp(scene, q, []), null);
      } else if (wet) aboard++;
      if (last && i > 6 * 60 + 30) for (const key of ['hands', 'feet', 'shoulders', 'hips']) for (const n of [R, L]) jump = Math.max(jump, gap(q[key][n], last[key][n]) * 60);
      last = q;
    }
    assert.ok(wet > 60 && aboard > 60, `he went in and came aboard again: ${wet}, ${aboard}`);
    assert.ok(off < .02, `where the physics has him: ${off}`);
    assert.ok(jump < 12, `and he glides from the one to the other: ${jump}`);
  }
});

test('the picture never changes the body the hull carries', () => {
  const S = createSimulation(), env = { ...S.physics.DEFAULT_ENV, boatId: 'laser', shelter: false, speed: 6 };
  const s = S.createBoat('laser', { x: 0, y: -13000, theta: 2.3 }, env), scene = stage();
  for (let i = 0; i < 120; i++) {
    S.stepBoat(s, { steer: 0, trim: 0 }, env, 1 / 60);
    const before = JSON.stringify(s.crewJoints);
    draw(scene, s, 1 / 60);
    assert.equal(JSON.stringify(s.crewJoints), before);
  }
});
