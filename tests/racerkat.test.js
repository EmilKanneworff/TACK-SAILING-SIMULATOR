'use strict';
// Racerkat 40: two narrow hulls, a tunnel under the deck between them and two
// racing engines. She has to float level, make 90 to 100 knots, turn without
// going over and stay sound at full throttle in a sea.
const test = require('node:test'), assert = require('node:assert/strict');
const sim = require('../assets/simulation/node').createSimulation();
const D = Math.PI / 180, dt = 1 / 60, KNOT = 1.9438444924;
const c = sim.profiles.get('racerkat');
const CALM = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'hard', boatId: 'racerkat' };
const BARE = { difficulty: 'hard', steer: 0, trim: 0, sheetTarget: 0, crewPose: 1, rig: { mainDown: true, jibDown: true }, motor: { throttle: 0, trimAuto: true } };

function sail(seconds, { env = CALM, steer = () => 0, difficulty = 'hard', throttle = 1, state } = {}) {
  const s = state || sim.createBoat('racerkat', { x: 0, y: -20000, theta: 0 }, env), seen = { heel: 0, pitch: [0, 0], fast: 0, heave: 0 };
  for (let i = 1; i <= seconds * 60; i++) {
    sim.stepBoat(s, { ...BARE, difficulty, steer: steer(i * dt), motor: { throttle, trimAuto: true } }, { ...env, difficulty }, dt);
    assert.ok([s.x, s.y, s.heave, s.vx, s.vy, s.heel, s.pitch, s.omega, s.heelRate, s.pitchRate, ...s.motor.engines.map(e => e.rpm)].every(Number.isFinite), `the numbers broke down at ${(i * dt).toFixed(1)} s`);
    seen.heel = Math.max(seen.heel, Math.abs(s.heel)); seen.pitch = [Math.min(seen.pitch[0], s.pitch), Math.max(seen.pitch[1], s.pitch)];
    seen.fast = Math.max(seen.fast, Math.hypot(s.vx, s.vy)); seen.heave = Math.max(seen.heave, s.heave);
  }
  return { s, seen, knots: Math.hypot(s.vx, s.vy) * KNOT };
}

test('she is a catamaran of the size said', () => {
  assert.equal(c.length, 13.4);
  assert.ok(c.beam > 3.3 && c.beam < 3.6, `${c.beam} m beam`);
  assert.equal(c.hullOffsets.length, 2);
  // Fuel and two people; the second is a guest, some 80 kg more.
  assert.ok(c.mass + 80 > 3800 && c.mass + 80 < 4200, `${c.mass} kg`);
});

test('at rest she floats level on both hulls', () => {
  const { s } = sail(20, { throttle: 0 });
  assert.ok(Math.abs(s.heel) < .5 * D, `${(s.heel / D).toFixed(2)} degrees of heel`);
  assert.ok(Math.abs(s.pitch) < 1.5 * D, `${(s.pitch / D).toFixed(2)} degrees of pitch`);
  assert.ok(Math.abs(s.heave) < .25, `${s.heave.toFixed(2)} m from her lines`);
});

test('flat out on calm water she makes 98 to 100 knots, 90 within ten seconds, and runs straight and level', () => {
  const { s, seen, knots } = sail(60);
  assert.ok(knots > 97.5 && knots < 100.5, `${knots.toFixed(1)} knots`);
  assert.ok(sail(10).knots > 90, 'she is slow to get going');
  assert.ok(seen.heel < 2 * D, `${(seen.heel / D).toFixed(1)} degrees of heel`);
  assert.ok(seen.pitch[1] < 6 * D && seen.pitch[0] > -2 * D, `pitch ${seen.pitch.map(v => (v / D).toFixed(1))}`);
  assert.ok(Math.abs(s.pitchRate) < .02, 'she does not porpoise');
});

test('full wheel either way at speed turns her and does not throw her over', () => {
  for (const difficulty of ['easy', 'hard']) for (const side of [1, -1]) {
    const fast = sail(30, { difficulty }), theta = fast.s.theta;
    const { s, seen } = sail(8, { difficulty, state: fast.s, steer: () => side });
    assert.ok(Math.abs(s.theta - theta) > 20 * D, `${difficulty}: turned ${((s.theta - theta) / D).toFixed(0)} degrees`);
    assert.ok(seen.heel < 15 * D, `${difficulty}: heeled ${(seen.heel / D).toFixed(0)} degrees`);
    assert.ok(!s.capsized);
    // The skipper on Easy lifts only a little.
    assert.ok(seen.heel < 2 * D && Math.hypot(s.vx, s.vy) * KNOT > 80, `${difficulty}: ${(Math.hypot(s.vx, s.vy) * KNOT).toFixed(0)} knots`);
  }
});

test('slammed from lock to lock at full throttle she stays on her feet', () => {
  for (const difficulty of ['easy', 'hard']) {
    const { s, seen } = sail(60, { difficulty, steer: t => t < 25 ? 0 : Math.floor(t / 3) % 2 ? 1 : -1 });
    assert.ok(!s.capsized && seen.heel < 25 * D, `${difficulty}: ${(seen.heel / D).toFixed(0)} degrees`);
  }
});

test('in chop and big waves at full throttle she stays sound and the right way up', () => {
  for (const [waveHeight, speed] of [[.5, 7], [1.5, 12], [3, 16]]) for (const direction of [0, 90, 180]) for (const difficulty of ['easy', 'hard']) {
    const env = { ...CALM, waveHeight, chop: 1, speed, direction }, at = `${waveHeight} m from ${direction}, ${difficulty}`;
    const { s, seen } = sail(45, { env, difficulty, steer: t => t > 30 ? Math.floor(t / 5) % 2 ? .5 : -.5 : 0 });
    assert.ok(!s.capsized && seen.heel < 60 * D, `${at}: ${(seen.heel / D).toFixed(0)} degrees of heel`);
    assert.ok(seen.pitch[0] > -20 * D && seen.pitch[1] < 30 * D, `${at}: pitch ${seen.pitch.map(v => (v / D).toFixed(0))}`);
    assert.ok(seen.fast < 120 / KNOT, `${at}: ${(seen.fast * KNOT).toFixed(0)} knots`);
    assert.ok(seen.heave < 6, `${at}: ${seen.heave.toFixed(1)} m up`);
  }
});

test('the air under her wing deck never carries more than its share of her', () => {
  const lift = sim.powerboat.tunnelLift;
  const most = c.tunnel.share * c.mass * c.gravity;
  for (const pitch of [-10, 0, 5, 11, 19, 40]) {
    const up = lift({ pitch: pitch * D, heel: 0 }, c, 60);
    assert.ok(up >= 0 && up <= most + 1e-6, `${pitch} degrees: ${up.toFixed(0)} N`);
    if (pitch > 20) assert.equal(up, 0, 'it has broken away');
  }
});
