'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

// The Hobie 16: 5.05 x 2.42 m, a platform of 145 kg, 13.77 + 5.12 m² of sail and
// two on the wire. The speeds are estimates for such a boat, not measurements.
// Wind is at 2 m.
const P = sim.physics, KNOT = .514444, D = P.DEG, dt = 1 / 60;
const heading = twa => (90 - twa) * D, speed = s => Math.hypot(s.vx, s.vy) / KNOT;
const between = (value, low, high, what) => assert.ok(value >= low && value <= high, `${what}: ${value} is outside ${low} to ${high}`);
const finite = s => assert.ok([s.x, s.y, s.vx, s.vy, s.heave, s.heel, s.pitch, s.theta, s.omega].every(Number.isFinite), 'all values are finite');

function launch(wind, twa, trim, level = 'hard') {
  const env = { ...P.DEFAULT_ENV, boatId: 'hobie16', windReferenceHeight: 2, difficulty: level, speed: wind, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, helmHold: true };
  const theta = heading(twa);
  const s = sim.createBoat('hobie16', { x: 0, y: -13000, theta, vx: 3 * Math.cos(theta), vy: 3 * Math.sin(theta), crewPose: 3, crewSide: -Math.sign(twa), sheet: P.sheetFromTrim(trim, 'hobie16') }, env);
  return { s, env, twa, held: 0, clock: 0 };
}
function sail(b, seconds, orders = () => ({}), each) {
  const { s, env } = b;
  for (let i = 0; i < seconds * 60; i++) {
    const off = P.wrap(heading(b.twa) - s.theta);
    b.held = Math.abs(off) < .2 ? P.clamp(b.held + off * dt, -.5, .5) : 0;
    sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega - 1.1 * b.held, -1, 1), steerDigital: false, trim: 0, crewPose: 3, crew: -Math.sign(b.twa), difficulty: env.difficulty, ...orders(i * dt) }, env, dt);
    b.clock += dt * 1000; sim.recovery.update(s, env, b.clock); finite(s);
    each?.(s, i * dt);
  }
  return s;
}

test('hulls, crew and sails have the published size and weight', () => {
  const c = sim.profiles.get('hobie16');
  assert.deepEqual([c.name, c.length, c.beam, c.sailArea, c.mainArea, c.jibArea], ['Hobie 16', 5.05, 2.42, 18.89, 13.77, 5.12]);
  assert.equal(c.hullMass + c.rigMass + c.equipmentMass, 145);
  assert.equal(c.hullOffsets.length, 2);
  const s = sail(launch(0, 90, .5, 'easy'), 8, () => ({ crewPose: 1 }));
  between(Math.abs(s.heel / D), 0, 2, 'she lies level');
  between(Math.abs(s.pitch / D), 0, 4, 'and near level fore and aft');
});

test('on a reach she sails about the speeds of the class', () => {
  for (const [wind, twa, trim, low, high] of [[4, 90, .55, 6, 9.5], [6, 90, .55, 9, 13], [9, 90, .55, 14, 18.5], [12, 90, .3, 14, 23], [12, 120, .25, 16, 23]]) {
    const s = sail(launch(wind, twa, trim), 35);
    assert.ok(!s.capsized, `she stays up in ${wind} m/s`);
    between(speed(s), low, high, `knots in ${wind} m/s at ${twa}°`);
  }
});

test('the windward hull flies in a breeze with both on the wire, and not in light air', () => {
  const breeze = sail(launch(9, 75, .7), 30);
  assert.ok(!breeze.capsized);
  between(Math.abs(breeze.heel / D), 8, 30, 'heel with the hull flying');
  for (const member of breeze.crewJoints.members) assert.ok(member.wire > .9, 'both are on the wire');
  const lift = P.bodyPoint(breeze, { x: 0, y: -.1, z: Math.sign(breeze.crewCG.z) * 1.03 });
  assert.ok(lift.z > P.waveHeightAt(lift.x, lift.y, breeze.time, launch(9, 75, .7).env), 'the windward keel is clear of the water');
  const light = sail(launch(3, 75, .7), 20);
  between(Math.abs(light.heel / D), 0, 8, 'heel in light air');
});

test('she tacks in 6 m/s', () => {
  for (const level of ['easy', 'hard']) {
    const b = launch(6, 50, .85, level);
    sail(b, 12); b.twa = -50; let through = Infinity;
    sail(b, 14, t => ({ crewPose: t < 1.5 ? 1 : 3, crew: P.windwardCrewSide(b.s.wind) || -1 }), (s, t) => { if (through === Infinity && Math.abs(P.wrap(heading(-50) - s.theta)) < 10 * D) through = t; });
    between(through, 2, 9, `seconds to tack on ${level}`);
    assert.ok(!b.s.capsized && speed(b.s) > 6, 'she sails on');
  }
});

test('two people right her', () => {
  const b = launch(8, 70, .4);
  sail(b, 4); b.s.heel = 95 * D; let down = null, up = null;
  sail(b, 16, () => ({}), (s, t) => { if (s.capsized && down === null) down = t; if (down !== null && up === null && !s.capsized && !s.recovering) up = t; });
  assert.notEqual(down, null, 'she went over'); assert.notEqual(up, null, 'she came up');
});
