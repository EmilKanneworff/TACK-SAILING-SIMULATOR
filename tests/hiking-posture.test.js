'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const scope = vm.createContext({});
require('../assets/simulation/boats')(scope);
vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../assets/crew-motion.js'), 'utf8'), scope);
const { SailingBoats: B, SailingCrewMotion: M } = scope, D = 180 / Math.PI;
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function hike(side, demand, pose = 3) {
  const s = { boatId: 'laser', crewPoseBlend: pose, crewPose: pose, crewSide: side, crewSideBlend: side, time: 0, boom: -side * .3, rudder: 0, sheet: .8 };
  const body = B.crewPoseAt(s), scene = { laserDetailed: true, mastX: B.get('laser').mastX, rig: { boomY: .98, boomLength: 2.73 }, model: B.get('laser') };
  const shown = M.pose(scene, body, s, 0, { hike: demand, fore: 0, side: 0, compression: 0, brace: 0, trim: 0, horizonRoll: 0 });
  const torso = Math.atan2(shown.chest.y - shown.pelvis.y, side * (shown.chest.z - shown.pelvis.z)) * D;
  const knee = q => 2 * Math.asin(gap(q.hips[0], q.feet[0]) / .94) * D;
  return { body, shown, torso, knees: knee(shown), before: knee(body) };
}

// Films of a Laser close-hauled in 10-14 knots: the back 50-60 degrees up from the horizontal
// on straight legs, down to about 20-30 in a gust, hands in front of the chest and the head up.
test('the Laser sailor sits up in steady hiking and lies back in a gust, with the same weight outboard', () => {
  for (const side of [-1, 1]) {
    const steady = hike(side, 1), gust = hike(side, 1.65);
    assert.ok(steady.torso > 48 && steady.torso < 64, 'steady ' + steady.torso);
    assert.ok(gust.torso < 36 && gust.torso > 15, 'gust ' + gust.torso);
    assert.ok(steady.knees > steady.before + 20, 'legs ' + [steady.before, steady.knees]);
    for (const { body, shown } of [steady, gust]) {
      for (const hand of shown.hands) {
        assert.ok(gap(hand, shown.chest) < .5 && hand.y > shown.pelvis.y + .15, 'hands in front of the chest');
        assert.ok(side * (shown.chest.z - hand.z) > .18, 'hands inboard of the chest ' + hand.z);
        assert.ok(gap(hand, shown.head) > .28, 'hands clear of the face');
      }
      const neck = Math.atan2(shown.head.y - shown.chest.y, side * (shown.head.z - shown.chest.z)) * D;
      const back = Math.atan2(shown.chest.y - shown.pelvis.y, side * (shown.chest.z - shown.pelvis.z)) * D;
      assert.ok(neck > back + 10, 'the head is held up ' + [neck, back]);
      const seen = M.massCentre(shown), own = M.massCentre(body);
      for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(own[axis] - body.cg[axis]) < 1e-9, 'shared segment masses');
      assert.ok(Math.abs(seen.z - body.cg.z) < .02, 'visible weight ' + [seen.z, body.cg.z]);
      assert.ok(Math.abs(seen.y - body.cg.y) < .06);
      for (let i = 0; i < 2; i++) {
        for (const [a, b, length] of [['hips', 'knees', .47], ['knees', 'feet', .47], ['shoulders', 'elbows', .32], ['elbows', 'hands', .31]])
          assert.ok(Math.abs(gap(shown[a][i], shown[b][i]) - length) < .004, a + '-' + b);
      }
    }
  }
});

test('the hiking posture starts and ends at the shared stance without a jump', () => {
  for (const side of [-1, 1]) {
    let last = hike(side, 1, 2);
    for (let pose = 2.01; pose <= 3; pose += .01) {
      const next = hike(side, 1, pose);
      for (const joint of ['pelvis', 'chest', 'head']) assert.ok(gap(last.shown[joint], next.shown[joint]) < .03, joint + pose);
      for (const joint of ['hands', 'knees', 'feet', 'elbows']) for (let i = 0; i < 2; i++)
        assert.ok(gap(last.shown[joint][i], next.shown[joint][i]) < .05, joint + ' ' + pose);
      last = next;
    }
  }
});

test('a hand closes round the bar it holds', () => {
  const { shown } = hike(-1, 1), d = { x: .3, y: .5, z: -.8 }, length = Math.hypot(d.x, d.y, d.z);
  for (const k of ['x', 'y', 'z']) d[k] /= length;
  const held = M.clasp(shown.hands[0], shown.elbows[0], d, -1), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const arm = { x: shown.hands[0].x - shown.elbows[0].x, y: shown.hands[0].y - shown.elbows[0].y, z: shown.hands[0].z - shown.elbows[0].z };
  assert.ok(Math.abs(dot(held.knuckles, arm)) < 1e-9 && Math.abs(dot(held.palm, arm)) < 1e-9);
  assert.ok(Math.abs(dot(held.palm, d)) < 1e-9, 'the palm lies along the bar');
  assert.ok(gap(held.bar, shown.hands[0]) < .04, 'the bar is in the hand');
});
