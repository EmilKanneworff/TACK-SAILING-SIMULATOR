'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

// Jetski 320 is modelled on a 367 kg craft with 320 hp. 118.9 km/h is measured
// by satellite with one rider. Four seconds to 100 km/h is what the owner of
// the game asked for, and what the makers of such craft give.
const KMH = 1 / 3.6, KNOT = .514444, D = Math.PI / 180, dt = sim.fixedDt, model = sim.profiles.get('jetski');
const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const usual = { ...calm, speed: 5, gusts: .2, waveHeight: .35, chop: .35 };
const jet = (initial = {}, env = calm) => sim.createBoat('jetski', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0, ...initial }, env);
const running = (knots, env = calm, theta = 0) => jet({ theta, vx: knots * KNOT * Math.cos(theta), vy: knots * KNOT * Math.sin(theta), ...(knots > 15 && { heave: .2, pitch: .03 }) }, env);
const speed = s => Math.hypot(s.vx, s.vy);
const ahead = s => s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta);
function drive(s, seconds, motor, { steer = 0, env = calm, each } = {}) {
  for (let i = 1; i <= Math.round(seconds / dt); i++) {
    sim.stepBoat(s, { steer, trim: 0, crewPose: 2, helmHold: true, difficulty: env.difficulty, motor }, env, dt);
    if (each?.(s, i * dt) === false) break;
  }
  return s;
}
const between = (value, low, high, what) => assert.ok(value >= low && value <= high, `${what}: ${value} is outside ${low} to ${high}`);
const within = (value, wanted, share, what) => between(value, wanted * (1 - share), wanted * (1 + share), what);

test('she weighs what the real one weighs with fuel and a rider, and floats level', () => {
  const s = drive(jet(), 10, { throttle: 0 });
  between(s.hydro.weight / 9.81, 490, 505, 'mass');
  between(Math.abs(s.heel / D), 0, .5, 'heel at rest');
  between(s.pitch / D, -4, 4, 'trim at rest');
  assert.ok(speed(s) < .5, 'she stays where she is');
});

test('top speed and the time to 100 km/h are within five per cent', () => {
  for (const difficulty of ['easy', 'hard']) {
    const env = { ...calm, difficulty }, s = jet({}, env);
    drive(s, 1, { throttle: 0 }, { env });
    let hundred = 0, bow = 0;
    drive(s, 14, { throttle: 1 }, { env, each: (b, t) => {
      if (!hundred && speed(b) >= 100 * KMH) hundred = t;
      bow = Math.max(bow, b.pitch / D);
    } });
    within(speed(s) / KMH, 118.9, .05, 'top speed in km/h');
    within(hundred, 4, .05, 'seconds to 100 km/h');
    between(bow, 4, 16, 'greatest bow-up angle');
    between(s.pitch / D, .5, 6, 'trim at full speed');
    between(Math.abs(s.heel / D), 0, 3, 'she runs straight and upright');
  }
});

test('more lever is always more speed', () => {
  const s = jet(), found = [];
  for (const throttle of [.15, .3, .5, .75, 1]) { drive(s, 10, { throttle }); found.push(speed(s) / KNOT); }
  assert.ok(found.every((v, i) => !i || v > found[i - 1] + 2), 'knots: ' + found.map(v => v.toFixed(1)));
  between(found[0], 2, 14, 'knots at a touch of the lever');
});

test('she carves: in under the turn, tight, and upright again after', () => {
  for (const difficulty of ['easy', 'hard']) for (const [knots, steer, seconds] of [[24, 1, 5], [40, -1, 5], [40, 1, 5]]) {
    const env = { ...calm, difficulty }, s = running(knots, env);
    drive(s, 1.5, { throttle: .55 * knots / 30 }, { env });
    let half = 0, turned = 0, last = s.theta, lean = 0, n = 0;
    drive(s, 6, { throttle: 1 }, { env, steer, each: (b, t) => {
      turned += Math.atan2(Math.sin(last - b.theta), Math.cos(last - b.theta)) * steer; last = b.theta;
      if (!half && turned >= Math.PI) half = t;
      if (t > 1.2) { lean += b.heel * steer / D; n++; }
    } });
    const where = `${knots} knots, ${difficulty}, bars ${steer}`;
    between(half, 2, seconds, 'seconds to turn round, ' + where);
    between(lean / n, 10, 45, 'mean lean into the turn, ' + where);
    assert.equal(s.motor.rider.on, true);
    drive(s, 4, { throttle: .7 }, { env });
    between(Math.abs(s.heel / D), 0, 6, 'heel after the turn, ' + where);
  }
});

test('with the lever let go she turns less and slows, and at walking pace hardly at all', () => {
  const turn = (knots, throttle) => { const s = running(knots); drive(s, 1, { throttle: knots > 15 ? .6 : .12 }); const from = s.theta, pace = speed(s); drive(s, 1.5, { throttle }, { steer: 1 }); return [Math.abs(from - s.theta) / D, speed(s) / pace]; };
  const [on] = turn(28, .8), [off, left] = turn(28, 0);
  between(off / on, .35, .8, 'share of the turn she makes without the lever');
  assert.ok(left < .85, 'she slows: ' + left);
  const [slow] = turn(4, .5), [drift] = turn(4, 0);
  assert.ok(slow > 2.2 * drift, `at 4 knots with power ${slow}, without ${drift}`);
});

test('the bucket stops her and takes her slowly astern', () => {
  const s = running(48);
  drive(s, 3, { throttle: .8 });
  const from = speed(s), x = s.x;
  let stop = 0;
  drive(s, 9, { throttle: -1 }, { each: (b, t) => { if (ahead(b) < 1.5) { stop = t; return false; } } });
  between(from / KNOT, 42, 60, 'knots before');
  between(stop, 1.5, 5, 'seconds to stop');
  between(s.x - x, 15, 75, 'metres to stop');
  assert.equal(s.motor.rider.on, true, 'the rider holds on');
  drive(s, 10, { throttle: -1 });
  between(-ahead(s) / KNOT, 2, 11, 'knots astern');
  assert.equal(s.motor.engines[0].gear, -1);
});

test('in the usual sea she jumps, lands and stays under her rider', () => {
  for (const difficulty of ['easy', 'hard']) {
    let falls = 0;
    for (let i = 0; i < 4; i++) {
      const env = { ...usual, difficulty, seed: 4 }, s = running(30, env, i * Math.PI / 2 + .3);
      drive(s, 12, { throttle: 1 }, { env, each: b => { if (!b.motor.rider.on) { falls++; return false; } } });
      for (const key of ['x', 'y', 'vx', 'vy', 'theta', 'heel', 'pitch', 'heave', 'omega']) assert.ok(Number.isFinite(s[key]), key);
    }
    assert.equal(falls, 0, 'straight ahead, ' + difficulty);
  }
});

test('thrown off, the engine stops, and the rider is back within seven seconds', () => {
  for (const waveHeight of [0, .35]) {
    const env = { ...usual, waveHeight }, s = jet({ heel: 1.75 }, env);
    let off = 0, back = 0;
    drive(s, 12, { throttle: 1 }, { env, each: (b, t) => {
      sim.recovery.update(b, env, t * 1000);
      if (!b.motor.rider.on && !off) off = t;
      if (off && !b.motor.rider.on) assert.equal(b.motor.order, 0, 'the cord cuts the engine');
      if (off && b.motor.rider.on) { back = t; return false; }
    } });
    assert.ok(off > 0, 'the rider comes off');
    between(back - off, 3, 7, 'seconds in the water');
    between(Math.abs(s.heel / D), 0, 25, 'she is upright again');
    drive(s, 4, { throttle: 1 }, { env });
    assert.ok(speed(s) > 8, 'and off they go');
  }
});

test('the rider is what is drawn, weighs what a rider weighs, and leans in', () => {
  const s = running(35);
  drive(s, 1, { throttle: .7 });
  drive(s, 1, { throttle: .7 }, { steer: 1 });
  const body = sim.jet.body(s, model), mass = body.segments.reduce((n, p) => n + p.mass, 0);
  within(mass, model.crewMass, .001, 'mass of the rider');
  assert.ok(body.cg.z > .08, 'the weight is on the inside of the turn');
  assert.deepEqual(JSON.parse(JSON.stringify(s.motor)), s.motor, 'plain data on the wire');
});

test('the body on her: seated on flat water, up in a crouch through a turn, and the head quieter than the deck', () => {
  const scope = { SailingBoats: sim.profiles }; scope.globalThis = scope;
  for (const file of ['craft-kit', 'jetski-rider']) vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/' + file + '.js'), 'utf8'), scope);
  const { Ride } = scope.TackCraftKit, seat = { x: -.08, hip: .60, foot: { x: .36, y: .135, z: .335 } }, grips = [1, -1].map(q => ({ x: .495, y: .9, z: q * .315 }));
  const watch = (s, seconds, motor, options = {}) => {
    const ride = new Ride(), rider = new scope.TackJetRider(), out = { head: [], deck: [] }; let pose;
    drive(s, seconds, motor, { ...options, each: (b, t) => {
      const c = Math.cos(b.theta), n = Math.sin(b.theta), axes = { fx: c, fy: n, rx: n, ry: -c };
      ride.step(b, axes); rider.step(b, b.motor, ride, (b.rudder || 0) / model.rudderMax);
      pose = rider.pose(b, b.motor, seat, { x: 0, y: 1, z: 0 }, grips, 0);
      assert.ok(rider.rise >= -.05 && rider.rise <= .34, 'never through the seat, never out of reach');
      for (const p of [pose.pelvis, pose.up, ...pose.hands, ...pose.feet, ...pose.knees]) assert.ok([p.x, p.y, p.z].every(Number.isFinite));
      // Height of the hips' place on the seat, and of the head, over the sea.
      const at = (x, y) => b.heave + x * Math.sin(b.pitch) + y * Math.cos(b.pitch);
      if (t > 2) { out.deck.push(at(-.08, .6)); out.head.push(at(pose.pelvis.x + pose.up.x * .73, pose.pelvis.y + pose.up.y * .73)); }
    } });
    return { rider, pose, ...out };
  };
  const flat = watch(running(35), 6, { throttle: .6 });
  assert.ok(flat.rider.stand < .1 && flat.rider.rise < .04, 'seated');
  between(flat.rider.fold, .05, .35, 'a little forward, in radians');
  const turn = watch(running(32), 1.1, { throttle: .7 }, { steer: 1 });
  assert.ok(turn.rider.stand > .6 && turn.rider.rise > .1, 'up from the seat');
  assert.ok(turn.pose.pelvis.z > .05 && turn.pose.up.z > .05, 'in over the inside');
  assert.ok(turn.pose.yaw < -.3, 'looking into the turn');
  // The jolts: the second difference of the height, step by step.
  const jolt = list => Math.sqrt(list.slice(2).reduce((n, v, i) => n + ((v - 2 * list[i + 1] + list[i]) / dt / dt) ** 2, 0) / list.length);
  let head = 0, deck = 0;
  for (const [knots, waveHeight, theta] of [[28, .5, 0], [28, .35, 2], [22, .7, 3.1]]) {
    const rough = watch(running(knots, { ...usual, waveHeight, chop: waveHeight, seed: 4 }, theta), 14, { throttle: .6 }, { env: { ...usual, waveHeight, chop: waveHeight, seed: 4 } });
    head += jolt(rough.head); deck += jolt(rough.deck);
  }
  assert.ok(head < deck, `the legs take the sea: ${(head / 3).toFixed(1)} against ${(deck / 3).toFixed(1)} m/s2`);
  const rest = watch(jet(), 7, { throttle: 0 });
  assert.ok(rest.pose.free && rest.pose.hands[1].y < .8 && rest.pose.hands[0].y > .85, 'at rest one hand lies on the thigh');
  const back = watch(jet(), 5, { throttle: -.6 });
  assert.ok(back.pose.yaw < -.9, 'astern the rider looks over the shoulder');
});

test('she carries an anchor, lines and a tow tube, and no rig', () => {
  assert.deepEqual(sim.gear.list('jetski'), ['anchor', 'berth', 'tube']);
});

test('run ashore at full speed she stops in the sand and is not thrown about', () => {
  // First up on a beach, where she stays, and then against the quay in Faaborg,
  // which throws her off and leaves her afloat beside it.
  for (const [x, y, theta, least] of [[300, -300, Math.PI / 2, 60], [450, -420, 2.37, 1]]) {
    const env = { ...calm, difficulty: 'hard' }, s = jet({ x, y, theta, vx: 30 * Math.cos(theta), vy: 30 * Math.sin(theta), heave: .2 }, env);
    let fastest = 0, aground = 0;
    drive(s, 30, { throttle: 1 }, { env, each: (b, t) => { sim.recovery.update(b, env, t * 1000); fastest = Math.max(fastest, speed(b)); if (b.ground?.contact) aground++; } });
    assert.ok(aground >= least, 'she reaches the shore');
    between(fastest / KNOT, 45, 74, 'greatest speed in knots');
  }
});

test('her bow never shakes from step to step, however hard she leaves the water', () => {
  let reversals = 0, hardest = 0;
  for (const way of [0, Math.PI / 2, 2.6]) for (const throttle of [.6, 1]) {
    const env = { ...calm, speed: 11, gusts: .1, waveHeight: .55, chop: .35 }, s = jet({ theta: way, vx: 20 * Math.cos(way), vy: 20 * Math.sin(way), heave: .2 }, env);
    let before = 0, row = 0;
    drive(s, 25, { throttle }, { env, each: () => {
      // How much the stem's speed up or down changes in one step, by her pitching.
      const now = s.pitchRate, change = (now - (s.lastPitch ?? now)) * 1.5; s.lastPitch = now;
      row = Math.abs(change) > .08 && change * before < 0 ? row + 1 : 0; before = Math.abs(change) > .08 ? change : 0;
      if (row >= 3) { reversals++; hardest = Math.max(hardest, Math.abs(change) * 60 / 9.81); }
    } });
  }
  // At 30 m/s a short wave is under her for a few steps only, and nods her by a g or so.
  // What shook her was a hundred steps of up to 26 g.
  assert.ok(reversals <= 5 && hardest < 2, reversals + ' steps back and forth, up to ' + hardest.toFixed(1) + ' g');
});

test('she rides over the waves, and does not run her bow into them', () => {
  // Against a rough sea and with it, at a third, two thirds and all of the lever.
  let under = 0, steps = 0, deepest = 0, over = 0;
  for (const seed of [4, 9]) for (const way of [0, Math.PI]) for (const throttle of [.35, .7, 1]) {
    const env = { ...calm, speed: 8, gusts: .2, waveHeight: .7, chop: .7, seed }, s = jet({ x: 300 * seed }, env);
    drive(s, dt, {}, { env }); const course = Math.atan2(-s.wind.vy, -s.wind.vx) + way; s.theta = course;
    for (let i = 0; i < 18 * 60; i++) {
      const off = Math.atan2(Math.sin(s.theta - course), Math.cos(s.theta - course));
      drive(s, dt, { throttle }, { env, steer: Math.max(-1, Math.min(1, off * 2)) });
      if (i < 5 * 60) continue;
      const deep = sim.physics.waterContact(s, { x: 1.55, y: .50, z: 0 }, env).depth;
      steps++; deepest = Math.max(deepest, deep); if (deep > .03) under++; if (s.capsized) over++;
    }
  }
  assert.ok(under / steps < .01, 'the hood is under water ' + (under / steps * 100).toFixed(1) + ' % of the time');
  assert.ok(deepest < .25, 'and never deep: ' + deepest.toFixed(2) + ' m'); assert.equal(over, 0, 'she stays upright');
});

test('1, 2 and 3 move the rider along the seat, and she trims with it', () => {
  const at = stance => drive(jet(), 10, { throttle: 0, stance });
  const fore = at(1), middle = at(0), aft = at(-1);
  between(fore.motor.rider.x - aft.motor.rider.x, .3, .4, 'the way the rider has moved');
  assert.ok(fore.pitch < middle.pitch && middle.pitch < aft.pitch, `pitch ${[fore.pitch, middle.pitch, aft.pitch].map(p => (p / D).toFixed(2))}`);
});
