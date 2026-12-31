'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

// Off the wind under the gennaker in a sea, every boat whose foredeck can go
// under (she has `wings`) rides up over the water ahead: she does not trip over
// her own bow. Boats are found by their data, so a new one is tested too.
const P = sim.physics, D = P.DEG, dt = 1 / 60;
const boats = sim.profiles.ALL.map(p => p.id).filter(id => { const c = sim.profiles.get(id); return c.wings && c.extraSails?.includes('gennaker'); });

// The times she goes over the bow in forty seconds. On Svær the sailor has
// sent the weight aft, as one does in a sea; on Let the crew goes by itself.
function pitchpoles(id, wind, twa, level, waveHeight) {
  const env = { ...P.DEFAULT_ENV, boatId: id, windReferenceHeight: 2, difficulty: level, speed: wind, direction: 0, gusts: 0, waveHeight, chop: waveHeight, shelter: false, helmHold: true };
  const head = (90 - twa) * D;
  const s = sim.createBoat(id, { x: 0, y: -13000, theta: head, vx: 3 * Math.cos(head), vy: 3 * Math.sin(head), crewPose: 2, crewSide: -1, sheet: P.sheetFromTrim(.2, id) }, env);
  let held = 0;
  for (let i = 0; i < 40 * 60; i++) {
    const off = P.wrap(head - s.theta);
    held = Math.abs(off) < .2 ? P.clamp(held + off * dt, -.5, .5) : 0;
    sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega - 1.1 * held, -1, 1), steerDigital: false, trim: 0, crewPose: level === 'easy' ? 3 : 2, crew: -1, foreAft: level === 'easy' ? 0 : -.6, difficulty: level, spinnaker: true, downwindType: 'gennaker' }, env, dt);
    sim.recovery.update(s, env, (i + 1) * dt * 1000);
    if (s.capsized) return s.pitch < -25 * D ? 1 : 0;
  }
  return 0;
}

test('boats with a gennaker and a foredeck ride over the sea instead of tripping on the bow', () => {
  assert.ok(boats.includes('29er') && boats.includes('skiff'), boats.join());
  for (const id of boats) {
    let count = 0;
    for (const level of ['easy', 'hard']) for (const wind of [9, 11]) for (const twa of [140, 160]) for (const wave of [.5, .8]) count += pitchpoles(id, wind, twa, level, wave);
    // Sixteen runs. A hard sea may still trip her now and then.
    assert.ok(count <= 1, `${id}: ${count} pitchpoles`);
  }
});
