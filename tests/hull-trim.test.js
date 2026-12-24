'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const scope = {};
require('../assets/simulation/boats')(scope);
const sim = createSimulation(), P = sim.physics, B = scope.SailingBoats, D = P.DEG;

// Sails on flat water in Hard with the crew in its place, and returns the mean
// of the last three seconds. Depths are the deepest wet point of the section.
function sail(boatId, { wind = 0, twa = 90, sheet = .2, kite, throttle, crewPose = 2, seconds = 30 }) {
  const c = P.configFor(boatId), theta = (90 - twa) * D, way = wind ? 3 : 0;
  const env = { ...P.DEFAULT_ENV, boatId, difficulty: 'hard', speed: wind, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false };
  const s = sim.createBoat(boatId, { x: 0, y: -13000, theta, vx: way * Math.cos(theta), vy: way * Math.sin(theta),
    sheet: P.sheetFromTrim(sheet, boatId), crewPose }, env);
  const depth = x => Math.max(...[-.8, -.4, 0, .4, .8].map(share => {
    const z = share * B.halfBeamAt(c, x), p = P.bodyPoint(s, { x, y: B.hullBottom(c, x, z), z });
    return P.waveHeightAt(p.x, p.y, s.time, env) - p.z;
  }));
  const mean = { pitch: 0, transom: 0, rudder: 0, knots: 0 }, steps = seconds * 60;
  for (let i = 0; i < steps; i++) {
    const steer = P.clamp(2.1 * P.wrap(s.theta - theta) + 1.3 * s.omega, -1, 1);
    sim.stepBoat(s, { steer: way ? steer : 0, steerDigital: false, trim: 0, crewPose, difficulty: 'hard',
      spinnaker: !!kite, downwindType: kite, motor: throttle ? { throttle } : undefined }, env, 1 / 60);
    if (i < steps - 180) continue;
    mean.pitch += s.pitch / D / 180;
    mean.transom += depth(c.hullSections[0][0]) / 180;
    mean.rudder += s.forces.rudder.wet / 180;
    mean.knots += Math.hypot(s.vx, s.vy) / .514444 / 180;
  }
  assert.ok(!s.capsized, boatId);
  return mean;
}

test('every conventional boat floats level at rest with her crew in place', () => {
  for (const id of ['laser', 'dinghy', 'yacht', 'ferry']) {
    const rest = sail(id, { seconds: 12, sheet: 0 });
    assert.ok(Math.abs(rest.pitch) < .3, `${id} ${JSON.stringify(rest)}`);
    assert.ok(rest.transom > 0, `${id} ${JSON.stringify(rest)}`);
  }
});

// The crew hikes when the sails ask for it. The gennaker is carried at 145°, close
// to the best angle to leeward for both classes (ORC certificates 2024).
test('the stern stays in the water when the boats are driven off the wind', () => {
  for (const [id, wind, twa, sheet, kite, bowUp] of [
    ['laser', 6, 90, .45, undefined, .5], ['laser', 9, 130, .3, undefined, .5],
    ['dinghy', 6, 90, .45, undefined, 0], ['dinghy', 10, 130, .2, undefined, .3],
    ['dinghy', 6, 145, .2, 'gennaker', .2], ['dinghy', 8, 145, .2, 'gennaker', 0],
    ['yacht', 10, 130, .2, undefined, -.6], ['yacht', 10, 145, .2, 'gennaker', -.6], ['yacht', 10, 150, .2, 'spinnaker', -.6]]) {
    const rest = sail(id, { seconds: 12, sheet: 0 }), run = sail(id, { wind, twa, sheet, kite, crewPose: wind > 7 || id === 'laser' || kite ? 3 : 2 });
    const label = JSON.stringify({ id, wind, twa, kite, rest, run });
    assert.ok(run.transom > .7 * rest.transom, label);
    assert.ok(run.pitch > bowUp && run.pitch < 4, label);
    assert.ok(run.rudder > .93 * rest.rudder, label);
  }
});

test('the ferry squats by the stern as she nears hull speed', () => {
  const slow = sail('ferry', { throttle: .3, seconds: 50 }), full = sail('ferry', { throttle: 1, seconds: 50 });
  assert.ok(full.pitch > slow.pitch + .5 && full.transom > slow.transom + .05, JSON.stringify({ slow, full }));
});
