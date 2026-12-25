'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createSimulation } = require('../assets/simulation/node');
const scope = vm.createContext({});
require('../assets/simulation/boats')(scope);
vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../assets/crew-motion.js'), 'utf8'), scope);
const { SailingBoats: B, SailingCrewMotion: M } = scope;
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const crew = (boatId, pose, side, fore = 0) => B.crewPoseAt({ boatId, crewPoseBlend: pose, crewSideBlend: side, crewForeAft: fore, time: 0 });
// Shortest way between two backs.
function between(a, b) {
  let best = Infinity;
  const at = (q, u) => ({ x: q.pelvis.x + (q.head.x - q.pelvis.x) * u, y: q.pelvis.y + (q.head.y - q.pelvis.y) * u, z: q.pelvis.z + (q.head.z - q.pelvis.z) * u });
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) best = Math.min(best, gap(at(a, i / 6), at(b, j / 6)));
  return best;
}

test('four people sit close together, no two alike, and nobody sits in another', () => {
  for (const id of ['dinghy', 'yacht']) for (const fore of [-1, 0, 1]) for (const pose of [1, 1.4, 2, 2.6, 3]) for (const side of [-1, -.5, 0, .7, 1]) {
    const { members } = crew(id, pose, side, fore);
    members.forEach((a, i) => members.slice(i + 1).forEach(b => assert.ok(between(a, b) > .43, `${id} ${pose} ${side} ${fore}: ${between(a, b)}`)));
    // Stretched out on the wire of the Racer it is the hands that differ, below.
    if (Math.abs(side) === 1 && (pose === 1 || pose === 2 || pose === 3 && id === 'yacht')) members.forEach((a, i) => members.slice(i + 1).forEach(b => {
      // The same body moved along the boat would have the same back, boots and way to face.
      const own = q => [q.chest.x - q.pelvis.x, q.chest.y - q.pelvis.y, q.chest.z - q.pelvis.z, q.feet[0].x - q.feet[1].x, q.feet[0].z - q.pelvis.z, q.turn];
      const differs = Math.hypot(...own(a).map((v, k) => v - own(b)[k]));
      assert.ok(differs > .12, `${id} ${pose}: two sit alike, ${differs}`);
    }));
  }
  // Shoulder to shoulder on the Racer, with room round the tiller.
  const x = crew('dinghy', 3, 1).members.map(q => q.pelvis.x);
  assert.ok(x[1] - x[0] > 1.2 && x[2] - x[1] < .7 && x[3] - x[2] < .7, x.join());
});

test('out on the wire the four have their hands in different places', () => {
  const model = B.get('dinghy'), scene = { model, mastX: model.mastX, rig: { boomY: model.boomY, boomLength: 4, mastTop: 12 } };
  const calm = { hike: 0, fore: 0, side: 0, compression: 0, brace: 0, trim: 0, horizonRoll: 0 };
  for (const side of [-1, 1]) {
    const s = { boatId: 'dinghy', crewPoseBlend: 3, crewPose: 3, crewSide: side, crewSideBlend: side, time: 0, boom: -side * .3, rudder: 0, sheet: .8 };
    const shown = B.crewPoseAt(s).members.map((body, i) => M.pose(scene, body, s, i, calm));
    const reach = shown.map(q => q.hands.flatMap(h => [h.x - q.chest.x, h.y - q.chest.y, (h.z - q.chest.z) * side]));
    reach.forEach((a, i) => reach.slice(i + 1).forEach(b => assert.ok(Math.hypot(...a.map((v, k) => v - b[k])) > .12, reach.join(' | '))));
    for (const q of shown) for (let i = 0; i < 2; i++) assert.ok(Math.abs(gap(q.shoulders[i], q.elbows[i]) - .32) < .01 && gap(q.elbows[i], q.hands[i]) < .33);
  }
});

test('the people that are drawn are the weight that heels and trims the boat', () => {
  for (const id of ['dinghy', 'yacht']) for (const fore of [-1, 0, 1]) for (const pose of [1, 2, 3]) {
    const body = crew(id, pose, 1, fore), centre = { x: 0, y: 0, z: 0 };
    for (const q of body.members) {
      const own = M.massCentre(q);
      for (const k in centre) centre[k] += own[k] / body.members.length;
      for (const [a, b, length] of [['hips', 'knees', .47], ['knees', 'feet', .47], ['shoulders', 'elbows', .32], ['elbows', 'hands', .31]])
        for (let i = 0; i < 2; i++) assert.ok(gap(q[a][i], q[b][i]) < length + .02, `${id} ${pose} ${a}-${b} ${gap(q[a][i], q[b][i])}`);
    }
    for (const k in centre) assert.ok(Math.abs(centre[k] - body.cg[k]) < 1e-6, `${id} ${pose} ${k}`);
  }
  // Everybody aft moves the weight aft by the range of the boat.
  for (const id of ['dinghy', 'yacht']) {
    const moved = crew(id, 2, 1, 0).cg.x - crew(id, 2, 1, -1).cg.x;
    assert.ok(Math.abs(moved - B.get(id).crewForeAftRange) < .12, `${id} ${moved}`);
  }
});

test('the crew get up, cross and move aft without a jump', () => {
  for (const id of ['dinghy', 'yacht']) {
    let worst = 0;
    for (const base of [1, 1.5, 2, 2.5, 3]) for (const [from, to, at] of [
      [1, 3, v => crew(id, v, 1)], [-1, 1, v => crew(id, base, v)], [-1, 1, v => crew(id, base, 1, v)]]) {
      let last = null;
      for (let v = from; v <= to + 1e-9; v += .01) {
        const { members } = at(v);
        if (last) members.forEach((q, i) => ['pelvis', 'chest', 'head', 'knees', 'feet', 'elbows', 'hands'].forEach(key =>
          [].concat(q[key]).forEach((p, n) => { worst = Math.max(worst, gap(p, [].concat(last[i][key])[n])); })));
        last = members;
      }
    }
    // Two metres of cockpit in a hundred steps, and an arm or a knee swinging as well.
    assert.ok(worst < .25, `${id} ${worst}`);
  }
});

test('the crew of the Racer hangs out on a beat, sits on the rail on a run, and moves aft when she planes', () => {
  const sim = createSimulation(), P = sim.physics, D = P.DEG;
  const sail = (speed, twa, sheet, kite) => {
    const env = { ...P.DEFAULT_ENV, boatId: 'dinghy', difficulty: 'easy', speed, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, ironsHelp: false };
    const theta = (90 - twa) * D, s = sim.createBoat('dinghy', { x: 0, y: -13000, theta, vx: 3.5 * Math.cos(theta), vy: 3.5 * Math.sin(theta), crewPose: 2, sheet: P.sheetFromTrim(sheet, 'dinghy') }, env);
    for (let i = 0; i < 40 * 60; i++) sim.stepBoat(s, { steer: P.clamp(-3 * P.wrap(theta - s.theta) + 1.3 * s.omega, -1, 1), difficulty: 'easy', spinnaker: kite, downwindType: 'gennaker' }, env, 1 / 60);
    return s;
  };
  const beat = sail(6, 48, .8, false), run = sail(9, 140, .14, true);
  assert.ok(beat.crewPoseBlend > 2.9, `beat ${beat.crewPoseBlend}`);
  assert.ok(Math.abs(beat.crewForeAft) < .1, `beat ${beat.crewForeAft}`);
  assert.ok(run.crewPoseBlend < 2.05, `run ${run.crewPoseBlend}`);
  assert.ok(Math.hypot(run.vx, run.vy) > 5.5 && run.crewForeAft < -.5, `run ${Math.hypot(run.vx, run.vy)} m/s ${run.crewForeAft}`);
  assert.ok(run.crewJoints.cg.x < beat.crewJoints.cg.x - .5, 'the weight goes with them');
});
