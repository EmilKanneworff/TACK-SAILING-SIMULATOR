'use strict';
// The humped footbridge over the mouth of the canal in Faaborg: a jetski and
// the small motorboats go under its middle, and a mast does not.
const test = require('node:test'), assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const sim = createSimulation(), PORT = { cx: -5, cy: 32.5 };
// The axis of the canal through the middle of its mouth, and across it.
const AX = [.681, -.733], ACROSS = [.733, .681], MOUTH = [31.55, 42.5];

function run(id, off, throttle = .25, seconds = 8) {
  const env = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'hard', boatId: id };
  const at = k => PORT[k ? 'cy' : 'cx'] + MOUTH[k] - 12 * AX[k] + off * ACROSS[k];
  const s = sim.createBoat(id, { x: at(0), y: at(1), theta: Math.atan2(AX[1], AX[0]), vx: 3 * AX[0], vy: 3 * AX[1] }, env);
  const control = { difficulty: 'hard', steer: 0, trim: 0, sheetTarget: 0, crewPose: 1, rig: { mainDown: true, jibDown: true }, motor: { throttle } };
  const log = sim.contact.trace(true), struck = new Set();
  try {
    for (let i = 0; i < 60 * seconds; i++) {
      log.length = 0; sim.stepBoat(s, control, env, 1 / 60);
      for (const q of log) if (q.what === 'pier' && q.force > 50) struck.add(q.part);
    }
  } finally { sim.contact.trace(false); }
  // How far she has come along the canal past the bridge.
  const along = (s.x - PORT.cx - MOUTH[0]) * AX[0] + (s.y - PORT.cy - MOUTH[1]) * AX[1];
  return { struck: [...struck], along };
}

test('a jetski, a RIB, a Mahogni and the inflatable go under the middle of the footbridge', () => {
  for (const id of ['jetski', 'rib', 'mahogni', 'gummi']) for (const off of [-.8, 0, .8]) {
    // A quarter of 20 hp is a walk, and below planing speed the inflatable climbs
    // her own bow wave, so she is given more throttle and more time.
    // The RIB's stronger engines make a quarter throttle 12 knots; .18 is the same walk as before.
    const r = id === 'gummi' ? run(id, off, .45, 12) : run(id, off, id === 'rib' ? .18 : .25), at = `${id}, ${off} m from the middle`;
    assert.deepEqual(r.struck, [], `${at}: struck the bridge with ${r.struck}`);
    assert.ok(r.along > 15, `${at}: only ${r.along.toFixed(1)} m into the canal`);
  }
});

test('a mast does not go under it', () => {
  const r = run('dinghy', 0);
  assert.ok(r.struck.includes('mast'), `the dinghy struck ${r.struck}`);
  assert.ok(r.along < 2, `the dinghy came ${r.along.toFixed(1)} m into the canal`);
});
