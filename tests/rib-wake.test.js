'use strict';

// What the RIB leaves on the water at full speed, as aerial films of fast twin-
// outboard boats show it: a white band from the propellers, and out beside it a
// white line where the sheet from each chine comes down, with dark water between
// them; and a rooster tail that stays low instead of a tall white cloud.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();
require('../assets/craft-kit.js');
require('../assets/fast-water.js');

const model = sim.profiles.get('rib'), dt = sim.fixedDt;
const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const halfBeamAt = x => { const q = model.hullSections; for (let i = 0; i < q.length - 1; i++) if (x >= q[i][0] && x <= q[i + 1][0]) return q[i][1] + (q[i + 1][1] - q[i][1]) * (x - q[i][0]) / (q[i + 1][0] - q[i][0]); return 0; };

function underWay() {
  const s = sim.createBoat('rib', { x: 0, y: -13000, theta: 0, vx: 20, vy: 0 }, calm);
  const scene = { model, P: sim.physics, halfBeamAt, isRemoteActor: false, quality: 'high' };
  const water = new globalThis.TackFastWater(scene), bands = [];
  const map = { drift: { x: 0, z: 0 }, band: (rows, torn) => bands.push({ rows, torn }) };
  for (let i = 0; i < Math.round(20 / dt); i++) {
    sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, helmHold: true, difficulty: 'easy', motor: { throttle: 1, bow: 0, trimAuto: true } }, calm, dt);
    if (i % 3 === 0) { bands.length = 0; water.lay(map, scene, s, null, 3 * dt); }
  }
  return { s, water, bands };
}

test('at full speed dark water lies between the propeller band and the white line of each chine', () => {
  const { s, water, bands } = underWay();
  assert.ok(Math.hypot(s.vx, s.vy) / .514444 > 45, 'she is at full speed');
  assert.equal(water.look.throwOut > .026, true);
  // How far out from her centre line a band reaches, some rows behind her.
  const across = (band, age) => {
    const row = band.rows[Math.min(band.rows.length - 1, Math.max(0, Math.round(age)))];
    const side = p => (p.x - s.x) * -Math.sin(s.theta) + (-(p.z) - s.y) * Math.cos(s.theta);
    return [side(row.a), side(row.b)].sort((a, b) => a - b);
  };
  const core = bands.filter(b => b.torn === water.look.torn), arms = bands.filter(b => b.torn === 1.3);
  assert.equal(core.length, 2, 'one band for each propeller');
  assert.equal(arms.length, 2, 'one line for each chine');
  for (const row of [6, 10]) {
    const band = core.map(b => across(b, row)), lines = arms.map(b => across(b, row));
    const outerBand = Math.max(...band.map(([a, b]) => Math.max(Math.abs(a), Math.abs(b))));
    const innerLine = Math.min(...lines.map(([a, b]) => Math.min(Math.abs(a), Math.abs(b))));
    assert.ok(innerLine - outerBand > .4, `row ${row}: line from ${innerLine.toFixed(2)} m, band to ${outerBand.toFixed(2)} m`);
  }
});

test('the rooster tail stays low: the race is thrown up at no more than 4.5 m/s at full speed', () => {
  const { s, water } = underWay();
  const V = Math.hypot(s.vx, s.vy), [r0, r1] = water.look.plume;
  assert.ok(r0 + r1 * V <= 4.5, `thrown up at ${(r0 + r1 * V).toFixed(1)} m/s`);
});
