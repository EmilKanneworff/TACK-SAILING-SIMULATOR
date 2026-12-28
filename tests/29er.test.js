'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

// The 29er: 4.45 x 1.77 m, hull 72 kg, 12.5 m² upwind and a gennaker of 16.83 m²,
// one on the wire and one hiking. The speeds are estimates for such a boat, not
// measurements. Wind is at 2 m.
const P = sim.physics, KNOT = .514444, D = P.DEG, dt = 1 / 60;
const sea = (knots, waveHeight = 0, difficulty = 'easy') => ({ ...P.DEFAULT_ENV, boatId: '29er', windReferenceHeight: 2, difficulty, speed: knots * KNOT, direction: 0, gusts: 0, waveHeight, chop: waveHeight, shelter: false, helmHold: true });
const speed = s => Math.hypot(s.vx, s.vy) / KNOT, heading = twa => (90 - twa) * D; // a positive angle has the wind over the port side
const between = (value, low, high, what) => assert.ok(value >= low && value <= high, `${what}: ${value} is outside ${low} to ${high}`);
const within = (value, wanted, share, what) => between(value, wanted * (1 - share), wanted * (1 + share), what);

function launch(knots, twa, { trim = .5, kite = false, wave = 0, level = 'easy', way = 3, pose = 2, side } = {}) {
  const env = sea(knots, wave, level), theta = heading(twa), windward = -Math.sign(twa);
  const s = sim.createBoat('29er', { x: 0, y: -13000, theta, vx: way * Math.cos(theta), vy: way * Math.sin(theta), crewPose: pose, crewSide: side ?? windward, sheet: P.sheetFromTrim(trim, '29er') }, env);
  return { s, env, twa, kite, held: 0 };
}
// Holds the course. `orders` is what else the sailor asks, as a value or by the time.
function sail(b, seconds, orders = {}, each) {
  const { s, env } = b;
  for (let i = 0; i < seconds * 60; i++) {
    const off = P.wrap(heading(b.twa) - s.theta), more = typeof orders === 'function' ? orders(s, i * dt) : orders;
    b.held = Math.abs(off) < .2 ? P.clamp(b.held + off * dt, -.5, .5) : 0;
    sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega - 1.1 * b.held, -1, 1), steerDigital: false, trim: 0, crewPose: 3, crew: -Math.sign(b.twa), difficulty: env.difficulty,
      spinnaker: b.kite, downwindType: b.kite ? 'gennaker' : undefined, ...more }, env, dt);
    b.clock = (b.clock || 0) + dt * 1000; sim.recovery.update(s, env, b.clock);
    if (each?.(s, i * dt) === false) break;
  }
  return s;
}
function steady(b, seconds = 40) {
  let sum = 0, n = 0;
  sail(b, seconds, {}, (s, t) => { if (t > seconds - 8) { sum += speed(s); n++; } assert.ok(!s.capsized, 'she stays up'); });
  return sum / n;
}

test('hull, crew and sails have the published size and weight', () => {
  const c = sim.profiles.get('29er');
  assert.deepEqual([c.name, c.length, c.beam, c.hullMass, c.sailArea, c.gennakerArea], ['29er', 4.45, 1.77, 72, 12.5, 16.83]);
  within(c.mainArea + c.jibArea, 12.5, .001, 'main and jib');
  assert.ok(c.wings.hull && 2 * c.wings.outer === c.beam, 'a flared hull, no wings');
  const s = sail(launch(3, 60, { trim: 0, way: 0 }), 10);
  within(s.hydro.weight / 9.81, c.hullMass + c.rigMass + c.equipmentMass + c.crewMass, .02, 'all of her');
});

test('she sails 8 to 10 knots to windward and planes under the gennaker', () => {
  between(steady(launch(14, 46, { trim: .8 })), 7.6, 10, 'to windward in 14 knots');
  // The gennaker at 140 degrees in 6, 7, 8 and 10 m/s of wind.
  for (const [ms, low, high] of [[6, 13, 14], [7, 15, 16.5], [8, 17, 18], [10, 19, 21]]) between(steady(launch(ms / KNOT, 140, { trim: .2, kite: true })), low, high, `with the gennaker in ${ms} m/s`);
  between(steady(launch(8 / KNOT, 46, { trim: .8 })), 7.5, 9.1, 'to windward in 8 m/s');
});

test('only the crew goes out on the wire, and the helm hikes from the side', () => {
  const out = sail(launch(16, 50, { trim: .8 }), 20), [helm, crew] = out.crewJoints.members, c = sim.profiles.get('29er'), side = Math.sign(crew.pelvis.z);
  assert.equal(helm.wire, 0, 'the helm has no wire'); assert.ok(crew.wire > .95, 'the crew hangs on hers');
  between(helm.pelvis.z * side, c.wings.outer - .15, c.wings.outer + .2, 'the helm sits on the side');
  between(helm.head.z * side, c.wings.outer, c.wings.outer + .6, 'and leans out');
  assert.ok(helm.feet[0].z * side < .5, 'with the feet under the strap in the well');
  assert.ok(crew.pelvis.z * side > c.wings.outer + .6, 'the crew hangs outside');
  between(crew.feet[0].z * side, c.wings.outer - .05, c.wings.outer + .15, 'with the boots on the side');
});

test('she tacks and gybes, with the gennaker too, and two people right her', () => {
  for (const [wind, twa, kite, trim] of [[10, 46, false, .8], [10, 140, true, .2]]) for (const level of ['easy', 'hard']) {
    const b = launch(wind, twa, { trim, kite, level });
    sail(b, 14, { gear: { balance: true } }); b.twa = -twa; let through = Infinity;
    sail(b, 14, (s, time) => ({ crewPose: time < 1.2 ? 1 : 3, crew: P.windwardCrewSide(s.wind) || -Math.sign(twa), gear: { balance: true } }), (s, time) => { if (through === Infinity && Math.abs(P.wrap(heading(b.twa) - s.theta)) < 8 * D) through = time; });
    assert.ok(!b.s.capsized, `${wind} kn ${twa}° ${level}`); between(through, .8, 7, `seconds to turn, ${wind} kn ${twa}° ${level}`);
    assert.ok(Math.sign(b.s.crewCG.z) === -Math.sign(b.twa), 'the crew has crossed'); assert.ok(speed(b.s) > 4.5, 'she sails on');
  }
  for (const [wind, side] of [[8, 1], [15, -1]]) {
    const b = launch(wind, 60, { trim: .5 }); sail(b, 6); b.s.heel = side * 92 * D; let down = null, up = null;
    sail(b, 14, {}, (s, t) => { if (s.capsized && down === null) down = t; if (down !== null && !s.capsized && !s.recovering) { up = t; return false; } });
    assert.notEqual(down, null, 'she went over'); assert.notEqual(up, null, 'she came up'); between(up - down, 2, 7, 'seconds to right her');
  }
});

test('the sails are drawn as cloth and the mast stands where the shrouds meet it', () => {
  const c = sim.profiles.get('29er');
  assert.ok(c.drawnCloth && c.oneRig && c.selfTacking);
  for (const id of ['skiff', '29er']) assert.ok(sim.profiles.get(id).wings, id);
  assert.equal(sim.profiles.get('skiff').wings.outer, 1.45, 'the 49er keeps her wings');
});
