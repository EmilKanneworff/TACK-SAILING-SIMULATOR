'use strict';
// The phases of a tack are read from the helm, the course and the wind, as the
// boat sails it. Reading them never touches the boat.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const Phase = require('../assets/simulation/tack-phase.js');

const dt = 1 / 60;
// Close-hauled in 7 m/s; at 10 s the helm goes `hold` seconds to windward, or
// until she is on the other tack.
function sail(boatId, { angle = 45, hold = 99 } = {}) {
  const sim = createSimulation(), P = sim.physics, D = P.DEG;
  const env = { ...P.DEFAULT_ENV, boatId, difficulty: 'easy', speed: 7, direction: 0, gusts: 0, waveHeight: .3, waves: .3, chop: .2, shelter: false };
  const course = (90 + angle) * D;
  const s = sim.createBoat(boatId, { x: 0, y: -13000, theta: course, vx: 3 * Math.cos(course), vy: 3 * Math.sin(course), sheet: .95, crewPose: 2, crewSide: -1, crewSideBlend: -1 }, env);
  const orders = { trim: 0, sheetTarget: .95, crewPose: 2, difficulty: 'easy', steerDigital: true }, memory = {}, seen = [];
  let done = false, across = null;
  for (let i = 0; i < 30 / dt; i++) {
    const t = i * dt - 10;
    let steer = t >= 0 && t < hold && !done ? 1 : 0;
    if (P.wrap(s.theta - (90 - angle + 17) * D) < 0) done = true;
    if (done && s.rudder > .01) steer = -1;
    sim.stepBoat(s, { ...orders, steer }, env, dt);
    if (across === null && s.wind.awa < -.05 && angle < 90) across = t;
    const before = JSON.stringify(s), { phase } = Phase.read(memory, s);
    assert.equal(JSON.stringify(s), before);
    if (phase !== (seen.at(-1)?.phase ?? 'saet')) seen.push({ phase, t: +t.toFixed(2) });
  }
  return { seen, across };
}

for (const boatId of ['yacht', 'dinghy']) test(`${boatId}: ready, turning, let go, haul, settled, on time`, () => {
  const { seen, across } = sail(boatId), text = JSON.stringify(seen), at = name => seen.find(p => p.phase === name).t;
  assert.deepEqual(seen.map(p => p.phase), ['klar', 'drejer', 'slip', 'hal', 'saet'], text);
  assert.ok(at('klar') > 0 && at('klar') < 1, text);
  assert.ok(at('drejer') >= at('klar') && at('drejer') < 3.5, text);
  assert.ok(Math.abs(at('slip') - across) < .2, text + ' ' + across);
  assert.ok(Math.abs(at('hal') - at('slip') - Phase.SLIP) < .05, text);
  assert.ok(Math.abs(at('saet') - at('slip') - Phase.HAUL) < .05, text);
});

test('a short touch of the helm is not a tack', () => {
  const { seen } = sail('yacht', { hold: .8 }), text = JSON.stringify(seen);
  assert.ok(seen.length && seen.every(p => ['klar', 'drejer', 'saet'].includes(p.phase)), text);
  assert.equal(seen.at(-1).phase, 'saet', text);
});

test('a gybe has no tack phases', () => {
  const { seen } = sail('yacht', { angle: 150, hold: 3 });
  assert.deepEqual(seen, []);
});
