'use strict';
// Nordic Folkboat: a small, heavy clinker boat with a long keel.
const test = require('node:test'), assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const sim = createSimulation(), P = sim.physics, K = sim.cloth, KNOT = 1852 / 3600, D = P.DEG, dt = 1 / 60;
const c = P.configFor('folkboat');
const field = speed => ({ ...P.DEFAULT_ENV, boatId: 'folkboat', difficulty: 'easy', windReferenceHeight: 2, speed,
  direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, helmHold: true });
const launch = (env, twa, trim) => {
  const theta = (90 - twa) * D;
  return sim.createBoat('folkboat', { x: 0, y: -13000, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta),
    sheet: P.sheetFromTrim(trim, 'folkboat'), crewPose: 2 }, env);
};
// Holds a true wind angle with the crew on the windward side, and returns the
// mean of the last eight seconds.
const sail = (speed, twa, trim, seconds = 45) => {
  const env = field(speed), s = launch(env, twa, trim), theta = (90 - twa) * D;
  let v = 0, heel = 0, n = 0, held = 0, most = 0;
  for (let i = 0; i < seconds * 60; i++) {
    const off = P.wrap(theta - s.theta);
    held = Math.abs(off) < .2 ? P.clamp(held + off * dt, -.5, .5) : 0;
    sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega - 1.1 * held, -1, 1), steerDigital: false, trim: 0, crewPose: 3, crew: -1, difficulty: 'easy' }, env, dt);
    most = Math.max(most, Math.abs(s.heel));
    if (i > (seconds - 8) * 60) { v += Math.hypot(s.vx, s.vy) / KNOT; heel += Math.abs(s.heel); n++; }
  }
  return { knots: v / n, heel: heel / n / D, most: most / D, s };
};
const between = (value, low, high, what) => assert.ok(value > low && value < high, `${what}: ${value.toFixed(2)} not in ${low}-${high}`);

test('she has the class sizes: 7.68 by 2.20 m, 24 m² of sail and a ton of iron in a long keel', () => {
  assert.equal(c.name, 'Folkebåd');
  assert.ok(Math.abs(c.length - 7.68) < .01 && Math.abs(c.beam - 2.20) < .01);
  assert.ok(Math.abs(c.mainArea + c.jibArea - 24) < .1);
  assert.equal(c.ballastMass, 1000);
  assert.ok(c.hullMass + c.rigMass + c.equipmentMass + c.ballastMass >= 1900, 'class weight 1930 kg');
  assert.ok(c.keelChord > 2.5);
  for (const [name, area] of [['main', c.mainArea], ['jib', c.jibArea]]) {
    const cut = K.cutOf(c, name);let cloth = 0;
    for (let j = 0; j < K.ROWS; j++) cloth += cut.width(cut.heights[j]) * cut.tall(j);
    assert.ok(Math.abs(cloth - area) < area * .08, `${name} cloth ${cloth} of ${area}`);
  }
});

// Published figures: at about 10 knots of wind she tacks through 80 degrees and
// makes about 5.5 kn on a broad reach and 4.8 kn downwind; never much over 6.
test('she sails as fast as a Folkboat on a beat and off the wind at 4, 6, 8 and 10 m/s', () => {
  for (const [ms, upLow, upHigh, runLow, runHigh] of [[4, 3.6, 4.8, 3.4, 4.6], [6, 4.5, 5.5, 4.6, 5.8], [8, 4.8, 5.8, 5.2, 6.3], [10, 4.8, 5.9, 5.5, 6.6]]) {
    const up = sail(ms, 42, .9), run = sail(ms, 140, .25);
    between(up.knots, upLow, upHigh, `close-hauled at ${ms} m/s`);
    between(run.knots, runLow, runHigh, `broad reach at ${ms} m/s`);
    assert.ok(!up.s.capsized && !run.s.capsized);
  }
});

test('she heels softly and then stands on her keel, and is not knocked down', () => {
  const light = sail(4, 42, .9), fresh = sail(8, 42, .9), hard = sail(14, 60, .9, 40);
  between(light.heel, 2, 12, 'heel at 4 m/s');
  between(fresh.heel, 18, 34, 'heel at 8 m/s');
  assert.ok(!hard.s.capsized && hard.most < 75, `heel in a gale ${hard.most}`);
});

test('she comes through the wind and sails on the other tack', () => {
  const env = field(6), s = launch(env, 45, .85);
  const hold = (twa, seconds) => { const theta = (90 - twa) * D; for (let i = 0; i < seconds * 60; i++) { const off = P.wrap(theta - s.theta); sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), trim: 0, crewPose: 2, difficulty: 'easy' }, env, dt); } };
  hold(45, 15);
  hold(-45, 25);
  assert.ok(Math.abs(P.wrap(s.theta - 135 * D)) < 15 * D, `heading ${s.theta / D}`);
  assert.ok(Math.hypot(s.vx, s.vy) / KNOT > 3.5, 'way after the tack');
});
