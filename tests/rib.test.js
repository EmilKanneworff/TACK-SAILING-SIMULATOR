'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

// RIB 600 is modelled on a 9.45 m boat with twin 300 hp outboards. Her speed
// at each engine speed, and the times to 20 and 30 knots at about 2300 kg,
// are measured on the real boat. The simulated ones may differ by 5 per cent.
const MEASURED = [[1000, 5.6], [2000, 10.3], [3000, 24.3], [4000, 35.0], [5000, 42.9], [6000, 52.2]];
const KNOT = .514444, D = Math.PI / 180, dt = sim.fixedDt, model = sim.profiles.get('rib');
// Since 29 December 2026 she pulls half as much again as the tested boat. The
// comparisons with the real one are made with that extra pull taken away. The
// slider cannot do it: it stands for a bigger engine, not a harder push.
const asTested = run => () => {
  const was = model.handling.power; model.handling.power = 1;
  try { run(); } finally { model.handling.power = was; }
};
const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const rib = (initial = {}, env = calm) => sim.createBoat('rib', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0, ...initial }, env);
const speed = s => Math.hypot(s.vx, s.vy) / KNOT;
const ahead = s => (s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta)) / KNOT;
function drive(s, seconds, motor, { steer = 0, env = calm, each } = {}) {
  for (let i = 1; i <= Math.round(seconds / dt); i++) {
    sim.stepBoat(s, { steer, trim: 0, crewPose: 2, helmHold: true, difficulty: env.difficulty, motor }, env, dt);
    each?.(s, i * dt);
  }
  return s;
}
const between = (value, low, high, what) => assert.ok(value >= low && value <= high, `${what}: ${value} is outside ${low} to ${high}`);
const within = (value, wanted, share, what) => between(value, wanted * (1 - share), wanted * (1 + share), what);
const steady = (s, seconds, motor, options) => {
  let sum = 0, n = 0;
  drive(s, seconds, motor, { ...options, each: b => { sum += speed(b); n++; } });
  return sum / n;
};
// Rolling start near the measured speed, so that each step settles quickly.
const running = (knots, load) => rib({ load, vx: knots * KNOT, ...(knots > 15 && { heave: .4, pitch: .04 }) });

test('she weighs what the tested boat weighed and floats on her hull', () => {
  const heavy = rib({ load: 'full' }), light = rib();
  between(heavy.hydro.weight / 9.81, 2280, 2320, 'mass with full load');
  between(light.hydro.weight / 9.81, 1900, 2050, 'mass with a light load');
  for (const s of [heavy, light]) {
    drive(s, 12, { throttle: 0 });
    between(s.pitch / D, 0, 3.5, 'trim at rest');
    between(Math.abs(s.heel / D), 0, .4, 'heel at rest');
    assert.ok(speed(s) < .1, 'she lies still in neutral');
  }
});

for (const [rpm, knots] of MEASURED) test(`${rpm} rpm gives ${knots} knots`, asTested(() => {
  const s = running(knots, 'full'), motor = { throttle: sim.powerboat.leverFor(model, rpm) };
  drive(s, 22, motor);
  within(steady(s, 3, motor), knots, .05, 'speed in knots');
  for (const engine of s.motor.engines) within(engine.rpm, rpm, .01, 'engine speed');
}));

test('she reaches 20 and 30 knots as fast as the real boat', asTested(() => {
  const s = rib({ load: 'full' });
  drive(s, 3, { throttle: 0 });
  let twenty = 0, thirty = 0, bow = 0;
  drive(s, 9, { throttle: 1 }, { each: (b, t) => {
    if (!twenty && speed(b) >= 20) twenty = t;
    if (!thirty && speed(b) >= 30) thirty = t;
    bow = Math.max(bow, b.pitch / D);
  } });
  within(twenty, 5.1, .05, 'seconds to 20 knots');
  within(thirty, 6.8, .05, 'seconds to 30 knots');
  // The bow comes up while she climbs over her own wave, and settles after.
  between(bow, 6, 12, 'greatest bow-up angle');
  between(s.pitch / D, 1, 4, 'trim once she planes');
}));

test('full throttle gives 52 knots with full load and about 55 with a light one', asTested(() => {
  const heavy = running(52, 'full'), light = running(54);
  drive(heavy, 25, { throttle: 1 });
  drive(light, 25, { throttle: 1 });
  within(speed(heavy), 52.2, .05, 'heavy');
  within(speed(light), 55, .05, 'light');
  assert.ok(speed(light) > speed(heavy) + .8);
}));

test('she leans into a turn at every speed and comes upright again', () => {
  for (const [throttle, knots] of [[.35, 18], [.5, 28], [.7, 40], [1, 54]]) for (const steer of [1, -1]) {
    const s = running(knots);
    drive(s, 4, { throttle });
    drive(s, 5, { throttle }, { steer });
    let least = Infinity, most = -Infinity;
    drive(s, 3, { throttle }, { steer, each: b => { least = Math.min(least, b.heel * steer / D); most = Math.max(most, b.heel * steer / D); } });
    between(least, 6, 33, `least lean at ${knots} knots`);
    between(most, 6, 38, `most lean at ${knots} knots`);
    assert.ok(s.omega * steer < -.05, 'she turns the way the wheel points');
    drive(s, 4, { throttle });
    between(Math.abs(s.heel / D), 0, 4, 'heel after the turn');
  }
});

// Twin 350 hp interceptor RIB on film: a full circle in about eight seconds at
// some 15 knots, two boat lengths across, heeled 25 to 30 degrees. Sea trials
// with an 8 m RIB (MAIB, Milly): circles 30 m across, heel 25 to 30 degrees.
test('held hard over with full power she keeps her lean all the way round', () => {
  for (const difficulty of ['easy', 'hard']) for (const steer of [1, -1]) {
    const env = { ...calm, difficulty }, s = running(54);
    drive(s, 4, { throttle: 1 }, { env });
    let least = Infinity, most = -Infinity;
    drive(s, 20, { throttle: 1 }, { env, steer, each: (b, t) => { if (t > 1.5) { least = Math.min(least, b.heel * steer / D); most = Math.max(most, b.heel * steer / D); } } });
    // With the pull and steering the owner chose on 29 December 2026 she breaks
    // loose on Hard at full speed and rocks: the lean swings outwards for a moment.
    between(least, difficulty === 'hard' ? -26 : 18, 32, `least lean, ${difficulty}, wheel ${steer}`);
    between(most, 24, 38, `most lean, ${difficulty}, wheel ${steer}`);
    // Since 29 December 2026, wanted by the owner: tighter once slowed than on film.
    between(speed(s), 6, difficulty === 'hard' ? 40 : 26, 'knots round the circle');
  }
});

test('hard over she circles as tight and as fast as the boats on film', () => {
  for (const difficulty of ['easy', 'hard']) {
    const env = { ...calm, difficulty }, s = running(28), motor = { throttle: .5 };
    drive(s, 6, motor, { env });
    let quarter = 0, round = 0, turned = 0, last = s.theta, path = 0, lean = 0, n = 0;
    drive(s, 20, motor, { env, steer: 1, each: (b, t) => {
      turned += Math.abs(Math.atan2(Math.sin(b.theta - last), Math.cos(b.theta - last))); last = b.theta;
      if (!quarter && turned >= Math.PI / 2) quarter = t;
      if (t > 6 && turned < 1e3) { round += Math.abs(b.omega) * dt; path += Math.hypot(b.vx, b.vy) * dt; lean += b.heel / D; n++; }
    } });
    between(quarter, 1.6, 4, 'seconds for the first 90 degrees, ' + difficulty);
    between(round / 14 / D, 32, 80, 'degrees a second round the circle, ' + difficulty);
    between(2 * path / round, 2.5, 30, 'metres across the circle, ' + difficulty);
    between(lean / n, 20, 32, 'lean, ' + difficulty);
    between(Math.abs(s.rudder / D), 20, 47, 'angle of the engines');
  }
});

test('at full speed in the usual chop she bites, leans in and comes round', () => {
  for (const difficulty of ['easy', 'hard']) for (const steer of [1, -1]) {
    const env = { ...calm, speed: 5, gusts: .2, waveHeight: .35, chop: .35, difficulty }, s = rib({ vx: 54 * KNOT, heave: .4, pitch: .04 }, env);
    drive(s, 4, { throttle: 1 }, { env });
    let quarter = 0, turned = 0, last = s.theta, lean = 0, n = 0;
    drive(s, 8, { throttle: 1 }, { env, steer, each: (b, t) => {
      turned += Math.abs(Math.atan2(Math.sin(b.theta - last), Math.cos(b.theta - last))); last = b.theta;
      if (!quarter && turned >= Math.PI / 2) quarter = t;
      if (t > 2) { lean += b.heel * steer / D; n++; }
    } });
    between(quarter, 2.5, 7, `seconds for 90 degrees, ${difficulty}, wheel ${steer}`);
    between(lean / n, 10, 34, `lean, ${difficulty}, wheel ${steer}`);
    assert.equal(s.capsized, false);
  }
});

const DEG = m => m.trim / D;
// Holds the switch until the engines stand at the angle.
const trimmed = (s, angle, throttle) => drive(s, 6, { throttle, trimAuto: false }, { each: b => { b.motor.trim = angle * D; } });

test('trim lifts and drops the bow, and has a best angle for speed', asTested(() => {
  const at = angle => {
    const s = running(52, 'full'), hold = { each: b => { b.motor.trim = angle * D; } };
    trimmed(s, angle, 1);
    drive(s, 14, { throttle: 1, trimAuto: false }, hold);
    let bow = 0, low = 99, high = -99, knots = 0, n = 0;
    drive(s, 4, { throttle: 1, trimAuto: false }, { each: b => { b.motor.trim = angle * D; bow += b.pitch / D; low = Math.min(low, b.pitch / D); high = Math.max(high, b.pitch / D); knots += speed(b); n++; } });
    return { bow: bow / n, swing: high - low, knots: knots / n, rpm: s.motor.engines[0].rpm };
  };
  const tucked = at(-6), best = at(5), over = at(12);
  assert.ok(tucked.bow + 1.2 < best.bow && best.bow < over.bow, 'the bow follows the trim');
  assert.ok(best.knots > tucked.knots + 2, `best ${best.knots}, in ${tucked.knots}`);
  assert.ok(best.knots > over.knots + 5, `best ${best.knots}, too far out ${over.knots}`);
  assert.ok(over.rpm > best.rpm && over.swing > 2 && best.swing < .5, 'too far out she porpoises and the propellers draw air');
  const start = angle => { let t20 = 0; drive(rib({ load: 'full' }), 9, { throttle: 1, trimAuto: false }, { each: (b, t) => { b.motor.trim = angle * D; if (!t20 && speed(b) >= 20) t20 = t; } }); return t20; };
  assert.ok(start(-4) + .3 < start(11), 'she planes sooner with the engines in');
}));

test('tucked right in at full speed she stays upright and holds her course', () => {
  for (const angle of [-3, -6]) {
    const s = rib();
    drive(s, 60, { throttle: 1, trimAuto: false }, { each: b => { b.motor.trim = angle * D; } });
    between(Math.abs(s.heel / D), 0, 7, `heel at trim ${angle}`);
    between(Math.abs(s.omega / D), 0, .5, `turn with the wheel amidships at trim ${angle}`);
  }
});

test('the trim switch is quick, stops at the end of the range, and then tilts', () => {
  const s = rib(), hold = (trim, seconds) => { drive(s, seconds, { throttle: 0, trim, trimAuto: false }); return DEG(s.motor); };
  assert.equal(s.motor?.trim ?? 0, 0);
  between(hold(1, .1), .3, 1.5, 'a tap moves it a little');
  between(hold(1, 1), 13.9, 14.01, 'one second to the end, where it stops');
  hold(0, .2);
  between(hold(1, .4), 13.9, 14.01, 'a new press rests there first');
  between(hold(1, 2.5), 71, 72.1, 'held on, it tilts them up');
  // Up there the propellers are dry, and she floats over shallower ground.
  assert.ok(s.motor.engines.every(e => e.wet < .05), 'propellers clear of the water');
  const lowest = p => sim.powerboat.lifted(s, model, p).y;
  assert.ok(lowest({ kind: 'rudder', x: -4.78, y: -1.5, z: .38 }) > -.45, 'nothing hangs below her keel');
  // Power and the automatic leave them up; lowered by hand, the automatic finds the best angle.
  drive(s, 3, { throttle: .5 });
  between(DEG(s.motor), 71, 72.1, 'they stay up until they are lowered');
  hold(-1, 1.6);
  drive(s, 14, { throttle: .8 });
  between(DEG(s.motor), 4, 6, 'left to itself');
  assert.ok(hold(-1, 1.5) <= -5.99, 'and all the way in');
});

test('the tubes only work when they are in the water', () => {
  const planing = running(40);
  drive(planing, 10, { throttle: .7 });
  const P = sim.physics, env = P.environment({ ...calm, boatId: 'rib' });
  const tubeDepth = s => Math.max(...sim.powerboat.strips(model).tubes.map(t => P.waterContact(s, { x: t.x, y: t.y, z: t.z }, env).depth));
  assert.ok(tubeDepth(planing) < 0, 'clear of the water on a straight course');
  // Pushed down on one side she is held up by that tube, more than by the bottom.
  const upright = rib(), righting = [5, 10, 15, 20].map(heel => -P.hydrostatics({ ...upright, heel: heel * D }, env, false).roll);
  assert.ok(righting.every((v, i) => v > 0 && (!i || v > righting[i - 1])), 'righting moment grows: ' + righting);
});

test('the engines turn her on the spot, one ahead and one astern', () => {
  for (const bow of [1, -1]) {
    const s = rib();
    drive(s, 10, { throttle: 0, bow });
    assert.ok(s.motor.engines[0].thrust * bow > 0 && s.motor.engines[1].thrust * bow < 0);
    between(-s.omega * bow / D, 5, 25, 'degrees a second');
    assert.ok(Math.hypot(s.x, s.y + 13000) < 6, 'within her own length');
  }
});

test('she goes astern, and steers as she does', () => {
  const s = drive(rib(), 8, { throttle: -.3 });
  between(ahead(s), -9, -3, 'speed astern');
  drive(s, 4, { throttle: -.3 }, { steer: 1 });
  assert.ok(s.omega > .05, 'wheel to starboard pulls the stern that way');
});

test('waves slam her and throw her clear, without breaking the numbers', () => {
  for (const [wind, waveHeight, throttle] of [[6, .4, .6], [8, .7, 1], [10, 1.2, 1]]) {
    const env = { ...calm, speed: wind, waveHeight, chop: .35, gusts: .2 }, s = rib({ theta: Math.PI / 2 }, env);
    let jumps = 0, flying = false, hardest = 0;
    drive(s, 30, { throttle }, { env, each: b => {
      const clear = b.motor.wetArea < .02;
      if (clear && !flying) jumps++;
      flying = clear;hardest = Math.max(hardest, b.motor.slam);
    } });
    for (const key of ['x', 'y', 'vx', 'vy', 'theta', 'heel', 'pitch', 'heave', 'omega']) assert.ok(Number.isFinite(s[key]), key);
    assert.equal(s.capsized, false);
    if (waveHeight > .5) assert.ok(jumps > 0, 'she leaves the water');
    assert.ok(hardest < 4, 'a slam is bounded');
  }
});

test('she is not the ferry: no gate, no ferry berth, and plain data on the wire', () => {
  assert.deepEqual(sim.gear.list('rib'), ['anchor', 'berth', 'tube']);
  const s = drive(rib(), 2, { throttle: .3, ramp: true, moor: true });
  assert.equal(s.motor.moored, null);
  assert.equal(s.motor.ramp, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(s.motor)), s.motor);
});

test('a player who drops out leaves her in neutral', () => {
  const { neutral } = require('../assets/simulation/live-room')(sim, require('../assets/settings'), require('../assets/course-editor-model'));
  const s = running(40);
  drive(s, 5, { throttle: .7 });
  const { motor, steer } = neutral({ steer: 1, motor: { throttle: .7, bow: .5, trim: 1, trimAuto: false } });
  assert.deepEqual([motor.trim, motor.trimAuto], [0, false]);
  drive(s, 25, motor, { steer });
  assert.ok(speed(s) < 3);
  assert.ok(s.motor.engines.every(engine => engine.gear === 0));
});

test('run ashore at full speed she stops in the sand and is not thrown about', () => {
  for (const [x, y, theta] of [[300, -300, Math.PI / 2], [600, -540, 2.37]]) {
    const env = { ...calm, difficulty: 'hard' }, s = rib({ x, y, theta, vx: 50 * KNOT * Math.cos(theta), vy: 50 * KNOT * Math.sin(theta), heave: .4 }, env);
    let fastest = 0, aground = 0;
    drive(s, 40, { throttle: 1 }, { env, each: b => { fastest = Math.max(fastest, speed(b)); if (b.ground?.contact) aground++; } });
    assert.ok(aground > 60, 'she reaches the shore');
    between(fastest, 45, 60, 'greatest speed in knots');
    between(Math.abs(s.heave), 0, 12, 'height');
  }
});
