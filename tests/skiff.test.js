'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

// Skiff 49 follows the two-man skiff she is modelled on: 4.99 x 2.90 m, hull 94
// kg and 125 kg ready to sail, 21.2 m² upwind and a gennaker of 38 m². The speeds
// are those measured with GPS on the real boats (doi.org/10.1017/S0373463325101355)
// and the 25 knots she does on a broad reach in a good wind. Wind is at 2 m.
const P = sim.physics, KNOT = .514444, D = P.DEG, dt = 1 / 60;
const sea = (knots, waveHeight = 0, difficulty = 'easy') => ({ ...P.DEFAULT_ENV, boatId: 'skiff', windReferenceHeight: 2, difficulty, speed: knots * KNOT, direction: 0, gusts: 0, waveHeight, chop: waveHeight, shelter: false, helmHold: true });
const speed = s => Math.hypot(s.vx, s.vy) / KNOT, heading = twa => (90 - twa) * D; // a positive angle has the wind over the port side
const between = (value, low, high, what) => assert.ok(value >= low && value <= high, `${what}: ${value} is outside ${low} to ${high}`);
const within = (value, wanted, share, what) => between(value, wanted * (1 - share), wanted * (1 + share), what);

function launch(knots, twa, { trim = .5, kite = false, wave = 0, level = 'easy', way = 3, pose = 2, side } = {}) {
  const env = sea(knots, wave, level), theta = heading(twa), windward = -Math.sign(twa);
  const s = sim.createBoat('skiff', { x: 0, y: -13000, theta, vx: way * Math.cos(theta), vy: way * Math.sin(theta), crewPose: pose, crewSide: side ?? windward, sheet: P.sheetFromTrim(trim, 'skiff') }, env);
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
  const c = sim.profiles.get('skiff');
  assert.deepEqual([c.length, c.beam, c.hullMass, c.sailArea, c.gennakerArea], [4.99, 2.90, 94, 21.2, 38]);
  assert.equal(c.hullMass + c.rigMass + c.equipmentMass, 125);
  between(c.crewMass, 150, 170, 'two people'); assert.ok(c.crewMass > c.hullMass + c.rigMass + c.equipmentMass, 'they weigh more than the boat');
  within(c.mainArea + c.jibArea, 21.2, .001, 'main and jib');
  assert.equal(2 * c.wings.outer, c.beam, 'the wings make the beam');
  const s = sail(launch(3, 60, { trim: 0, way: 0 }), 10);
  within(s.hydro.weight / 9.81, 125 + c.crewMass, .02, 'all of her');
});

test('she makes the speeds measured on the real boats', () => {
  within(steady(launch(10, 46, { trim: .8 })), 7.9, .05, 'to windward in 10 knots');
  within(steady(launch(10, 140, { trim: .2, kite: true })), 11.5, .05, 'with the gennaker in 10 knots');
});

test('she does 25 knots on a broad reach in a good wind', () => {
  within(steady(launch(24, 152, { trim: .1, kite: true })), 25, .05, 'top');
});

test('she planes early, with no hump to climb', () => {
  // More wind always gives more speed, and never in one leap. (At 120° she is already overpowered in 13 knots.)
  const speeds = [5, 6.5, 8, 9.5, 11, 13].map(wind => steady(launch(wind, 132, { trim: .3, kite: true }), 32));
  speeds.slice(1).forEach((v, i) => between(v / speeds[i], 1.03, 1.45, `step ${i + 1} of ${speeds.map(x => x.toFixed(1))}`));
  const planing = sail(launch(10, 130, { trim: .25, kite: true }), 30);
  between(planing.forces.planingLift / planing.hydro.weight, .3, .8, 'share of the weight the plane carries');
});

test('both go out on the wire as the wind grows, and nobody moves further out than ordered', () => {
  const pose = (wind, crewPose, level = 'hard') => { const b = launch(wind, 46, { trim: .8, level }); sail(b, 25, { crewPose, gear: { balance: true } }); assert.ok(!b.s.capsized); return b.s.crewPoseBlend; };
  const poses = [5, 9, 13].map(wind => pose(wind, 3));
  assert.ok(poses[0] < poses[1] && poses[1] < poses[2], poses.join());
  between(pose(8, 2), 1, 2.02, 'ordered to 2');
  // On the wire the feet are on the rail and the body outside it.
  const out = sail(launch(14, 50, { trim: .8 }), 20), c = sim.profiles.get('skiff');
  for (const one of out.crewJoints.members) { assert.ok(-one.pelvis.z > c.wings.outer + .6, 'hips outside'); between(-one.feet[0].z, c.wings.outer - .05, c.wings.outer + .12, 'boots on the rail'); }
});

test('on Svær the weight goes where it is sent, and with the help she stands by herself', () => {
  // With the two inside she lies still, also on Svær: the small step in the hull is theirs.
  for (const [level, gear] of [['easy', {}], ['hard', { balance: true }], ['hard', {}]]) {
    const b = launch(8, 60, { trim: 0, way: 0, level });
    sail(b, 25, { crewPose: 1, gear }); assert.ok(!b.s.capsized, 'inside on ' + level + ' ' + JSON.stringify(gear));
  }
  // Sent out on the wire with no way on, the help brings them in again. On Svær
  // they stay, and she lies over on them until a wing is in the water.
  const lean = gear => { const b = launch(8, 60, { trim: .6, way: 0, level: 'hard' }); let most = 0;
    sail(b, 6, { crewPose: 3, gear }, s => { assert.ok(!s.capsized); most = Math.max(most, s.heel * Math.sign(b.s.crewSide) / D); }); return { b, most }; };
  between(lean({ balance: true }).most, -1, 15, 'degrees to windward with the help');
  const alone = lean({});
  between(alone.most, 18, 40, 'degrees to windward on Svær');
  // The order from outside is a plain switch, off on Svær until it is asked for.
  assert.deepEqual(sim.gear.sanitize({ balance: true }), { balance: true }); assert.equal(sim.gear.sanitize({ balance: 1 }), null);
  assert.equal(sim.gear.read(alone.b.s, alone.b.env).balance, false);
});

test('the two who balance her have weight, so she lies quietly in light air', () => {
  for (const [wind, trim, level] of [[0, 0, 'easy'], [0, 0, 'hard'], [3, .4, 'hard'], [6, .6, 'easy']]) {
    const b = launch(wind, 60, { trim, level, way: wind ? 1 : 0, pose: 1 }); let was = null, jolt = 0, most = 0; if (!wind) b.s.heel = 8 * D;
    sail(b, 20, { crewPose: 1 }, (s, t) => {
      const a = P.axes(s.theta), side = s.vx * a.rx + s.vy * a.ry;
      if (t > 8) { jolt = Math.max(jolt, Math.abs(side - was) / dt / 9.81); most = Math.max(most, Math.abs(s.heel)); } was = side;
    });
    assert.ok(!b.s.capsized && jolt < .25 && most < 6 * D, `${wind} knots on ${level}: jolts of ${jolt.toFixed(2)} g, heel ${(most / D).toFixed(1)} degrees`);
  }
});

test('without the help the crew gives a little inside the stance it was sent to, and never more', () => {
  for (const crewPose of [1, 2, 3]) for (const knots of [6, 9, 14]) {
    const b = launch(knots, 60, { trim: .5, level: 'hard' }), at = [];
    sail(b, 6, { crewPose }, (s, t) => { if (t > 1.8 && !s.capsized) at.push(s.crewPoseBlend); });
    for (const pose of at) between(pose, Math.max(1, crewPose - .72), crewPose + .03, `pose ${crewPose} in ${knots} knots`);
  }
});

test('she tacks and gybes, with the gennaker too', () => {
  for (const [wind, twa, kite, trim] of [[10, 46, false, .8], [14, 46, false, .55], [10, 140, true, .2], [14, 142, true, .15]]) for (const level of ['easy', 'hard']) {
    const b = launch(wind, twa, { trim, kite, level });
    sail(b, 14, { gear: { balance: true } }); b.twa = -twa; let through = Infinity;
    // Nobody backs a self-tacking jib, so the last degrees of a tack take their time.
    // On Svær the sailor calls them in at once, and over when the wind has changed side.
    sail(b, 14, (s, time) => ({ crewPose: time < 1.2 ? 1 : 3, crew: P.windwardCrewSide(s.wind) || -Math.sign(twa), gear: { balance: true } }), (s, time) => { if (through === Infinity && Math.abs(P.wrap(heading(b.twa) - s.theta)) < 8 * D) through = time; });
    assert.ok(!b.s.capsized, `${wind} kn ${twa}° ${level}`); between(through, .8, 7, `seconds to turn, ${wind} kn ${twa}° ${level}`);
    assert.ok(Math.sign(b.s.crewCG.z) === -Math.sign(b.twa), 'the crew has crossed'); assert.ok(speed(b.s) > 5, 'she sails on');
  }
});

test('on Let the two come in as she bears away, before she rolls in over them', () => {
  // A player on the arrow keys, a third of a second late and only when she is more
  // than 6° off, sails close-hauled, then a reach, then bears away to 140°. As she
  // bears away the wind goes out of the sails, and the two on the wire must be in
  // before she rolls in over them. They hung on too long before, and she went over.
  for (const [seed, wind] of [[318031, 8.5], [318031, 9.5], [11, 10], [22, 10]]) {
    const env = { speed: wind, direction: 0, gusts: .5, waveHeight: .5, chop: .42, waveSeed: seed, windSeed: seed, shelter: false, difficulty: 'easy', boatId: 'skiff' };
    const legs = [50, 90, 140], s = sim.createBoat('skiff', { x: -1900, y: -2170, theta: heading(50) }, env), seen = []; let key = 0, sum = 0, n = 0;
    for (let i = 0; i < 75 * 60; i++) {
      const t = i * dt, goal = heading(legs[Math.floor(t / 25)]), w = s.wind?.twa ?? 0;
      seen.push(P.wrap(s.theta - goal)); const late = seen.length > 18 ? seen[seen.length - 18] : 0;
      key = Math.abs(late) > 6 * D ? Math.sign(late) : Math.abs(late) < 2 * D ? 0 : key;
      sim.stepBoat(s, { difficulty: 'easy', steer: key, steerDigital: true, trim: 0, sheetTarget: Math.abs(w) < 60 * D ? .75 : Math.abs(w) < 110 * D ? .45 : .2, crewPose: 3, crew: Math.sign(w) || 1 }, env, dt);
      assert.ok(!s.capsized, `${wind} m/s, seed ${seed}, ${t.toFixed(1)} s`);
      if (t > 58) { sum += P.wrap(s.theta - goal) ** 2; n++; }
    }
    between(Math.sqrt(sum / n) / D, 0, 9, `degrees off on the broad reach, ${wind} m/s, seed ${seed}`);
  }
});

test('the bow can dig in, and then she stops short', () => {
  // On Svær with the weight forward, in short steep waves and a lot of wind.
  let worst = 0, over = 0;
  for (const seed of [1, 2, 3]) {
    const b = launch(21, 135, { trim: .2, kite: true, wave: 1, level: 'hard' }); b.env.seed = seed; const past = [];
    sail(b, 30, { foreAft: .6, gear: { balance: true } }, s => { past.push(speed(s)); if (past.length > 60) worst = Math.max(worst, past[past.length - 61] - speed(s)); if (s.capsized) { over++; return false; } });
  }
  assert.ok(worst > 7, 'knots lost within a second: ' + worst); assert.ok(over >= 1, 'she goes over at least once');
  // A flat sea and the weight aft are safe.
  const calm = launch(15, 140, { trim: .2, kite: true, level: 'hard' }); sail(calm, 25, { foreAft: -.6 }); assert.ok(!calm.s.capsized);
});

test('two people right her within seven seconds', () => {
  for (const [wind, side, level] of [[8, 1, 'easy'], [8, -1, 'hard'], [15, 1, 'hard'], [15, -1, 'easy']]) {
    const b = launch(wind, 60, { trim: .5, level }); sail(b, 6); b.s.heel = side * 92 * D; let down = null, up = null;
    sail(b, 14, {}, (s, t) => { if (s.capsized && down === null) down = t; if (down !== null && !s.capsized && !s.recovering) { up = t; return false; } });
    assert.notEqual(down, null, 'she went over'); assert.notEqual(up, null, 'she came up'); between(up - down, 2, 7, 'seconds to right her');
  }
});

test('the two of them go across without throwing her about', () => {
  // Together they weigh more than she does. A body that turned over from one side to
  // the other in a single step once gave the hull 4.5 m/s the opposite way.
  for (const level of ['easy', 'hard']) for (const wind of [10, 17]) {
    const b = launch(wind, 50, { trim: .8, level }); let vx, vy, jump = 0;
    sail(b, 6);
    for (const twa of [-50, 130, -130]) {
      b.twa = twa; b.held = 0;
      sail(b, 8, { crewPose: 1 }, s => {
        if (vx !== undefined && !s.capsized && !s.recovering) jump = Math.max(jump, Math.hypot(s.vx - vx, s.vy - vy));
        vx = s.vx; vy = s.vy;
      });
    }
    assert.ok(jump < .6, `${level} in ${wind} knots: ${jump.toFixed(2)} m/s in one step`);
  }
});
