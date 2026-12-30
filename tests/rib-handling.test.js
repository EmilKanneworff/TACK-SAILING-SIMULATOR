'use strict';

// How the RIB 600 turns, grips and pulls since 29 December 2026, as the owner
// chose it: the wilder of the two tries. The numbers sit in RIB_HANDLING in powerboat-lines.js; these lock what they give.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

const KNOT = .514444, D = Math.PI / 180, dt = sim.fixedDt;
const env = difficulty => ({ speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty });
const between = (value, low, high, what) => assert.ok(value >= low && value <= high, `${what}: ${value} is outside ${low} to ${high}`);
const speed = s => Math.hypot(s.vx, s.vy);
const ahead = s => s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta);
function boat(difficulty) {
  const water = env(difficulty), s = sim.createBoat('rib', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, water);
  // Steps until the time is up or `each` returns true, and gives the time.
  s.run = (seconds, throttle, steer = 0, each) => {
    for (let i = 1; i <= Math.round(seconds / dt); i++) {
      sim.stepBoat(s, { steer, motor: { throttle }, helmHold: difficulty === 'easy', difficulty }, water, dt);
      if (each?.(i * dt)) return i * dt;
    }
    return null;
  };
  return s;
}
function halfTurn(s, throttle) {
  let turned = 0, last = s.theta, path = 0, quarter = null;
  const time = s.run(40, throttle, 1, t => {
    turned += Math.abs(Math.atan2(Math.sin(s.theta - last), Math.cos(s.theta - last))); last = s.theta; path += speed(s) * dt;
    quarter ??= turned >= Math.PI / 2 ? t : null;
    return turned >= Math.PI;
  });
  return { time, quarter, radius: path / Math.PI };
}

for (const difficulty of ['easy', 'hard']) {
  test(`the slower she goes the tighter she turns, ${difficulty}`, () => {
    const [low, mid, high] = [.25, .5, 1].map(throttle => { const s = boat(difficulty); s.run(30, throttle); return halfTurn(s, throttle); });
    between(low.radius, 4.5, 7, 'radius at 13 knots');
    between(mid.radius, 7.5, 11, 'radius at 30 knots');
    between(high.radius, 24, 55, 'radius at full speed');
    between(mid.time, 2.4, 3.8, 'seconds for 180 degrees at 30 knots');
    between(high.time, 5.5, 7, 'seconds for 180 degrees at full speed');
  });

  test(`full speed, gas off, hard over, straighten and full gas, ${difficulty}`, () => {
    const s = boat(difficulty);
    s.run(30, 1);
    const top = speed(s);
    // Off the gas with the wheel hard over, then gas to bring the stern round.
    s.run(1, 0, 1);
    const turn = halfTurn(s, .6), back = s.run(30, 1, 0, () => speed(s) >= .9 * top);
    between(1 + turn.time, 3, 5.5, 'seconds from letting the gas go to the half turn');
    between(back, 2.8, 4.5, 'seconds from straightening to nine tenths of top speed');
  });

  test(`straightened up she soon stops turning, ${difficulty}`, () => {
    const s = boat(difficulty);
    s.run(30, .5); s.run(5, .5, 1);
    let turned = 0, last = s.theta;
    const stop = s.run(5, .5, 0, () => { turned += Math.abs(Math.atan2(Math.sin(s.theta - last), Math.cos(s.theta - last))); last = s.theta; return Math.abs(s.omega) < 3 * D; });
    between(stop, 0, 1, 'seconds to stop turning');
    between(turned / D, 0, 18, 'degrees she carries on');
  });
}

test('gas in a sharp turn kicks the stern round, and off the gas she steers weakly', () => {
  const s = boat('hard');
  s.run(30, .5); s.run(3, 0, 1);
  const before = Math.abs(s.omega) / D;
  let after = 0;
  s.run(1, 1, 1, () => { after = Math.max(after, Math.abs(s.omega) / D); });
  assert.ok(after > before + 25, `yaw rate ${before} to ${after} degrees a second`);
  const turned = throttle => { const b = boat('hard'); b.run(30, .5); let sum = 0, last = b.theta; b.run(4, throttle, 1, () => { sum += Math.atan2(Math.sin(b.theta - last), Math.cos(b.theta - last)); last = b.theta; }); return Math.abs(sum) / D; };
  assert.ok(turned(.5) > 2.5 * turned(0));
});

test('in the turn she leans in, slides her stern a little and loses way', () => {
  const s = boat('hard');
  s.run(30, .5);
  const straight = speed(s);
  s.run(2, .5, 1);
  between(s.heel / D, 18, 36, 'lean into the turn');
  between(Math.abs(Math.atan2(s.vx * Math.sin(s.theta) - s.vy * Math.cos(s.theta), ahead(s))) / D, 4, 22, 'slide of the stern');
  assert.ok(speed(s) < .7 * straight);
});

test('the pull: top speed, from rest, and from full astern', () => {
  const s = boat('hard');
  s.run(40, 1);
  const top = speed(s);
  between(top / KNOT, 57, 61, 'top speed in knots');
  const rest = boat('hard');
  rest.run(3, 0);
  between(rest.run(20, 1, 0, () => speed(rest) >= .95 * top), 4.3, 5.4, 'seconds from rest');
  const back = boat('hard');
  back.run(15, -1);
  between(-ahead(back) / KNOT, 8.5, 11, 'knots astern');
  between(back.run(20, 1, 0, () => ahead(back) >= .95 * top), 4.6, 5.8, 'seconds from full astern');
});

test('full astern from full speed stops her hard, and the screws whip the water white', () => {
  const s = boat('hard');
  s.run(40, 1);
  let white = 0;
  const stop = s.run(10, -1, 0, () => { white = Math.max(white, s.motor.churn); return ahead(s) < 3 * KNOT; });
  between(stop, 2.7, 4, 'seconds to a near stop');
  assert.ok(white > .5);
});

test('the sliders: more pull, more steering, and never a roll over at full speed', () => {
  try {
    const at = (power, steer) => { sim.powerboat.tuning.rib = { power, steer }; const s = boat('hard'); s.run(30, 1); return s; };
    assert.ok(speed(at(2, 1)) > speed(at(.5, 1)) + 3);
    for (const steer of [.5, 2]) {
      const s = at(1, steer);
      s.run(12, 1, 1, () => assert.equal(s.capsized, false));
    }
    const slow = steer => { sim.powerboat.tuning.rib = { steer }; const s = boat('hard'); s.run(30, .25); return halfTurn(s, .25).radius; };
    assert.ok(slow(2) < slow(1) && slow(1) < slow(.5));
  } finally { delete sim.powerboat.tuning.rib; }
});

// Every boat with a motor has the two sliders. At 1 she is the boat as she is.
for (const id of sim.powerboat.TUNABLE) test(`${id}: the sliders change her pull and her steering, and 1 changes nothing`, () => {
  const sailer = id === 'yacht' || id === 'dinghy', water = env('easy');
  const run = tune => {
    if (tune) sim.powerboat.tuning[id] = tune;
    try {
      const s = sim.createBoat(id, { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, water);
      const go = (seconds, steer) => {
        for (let i = 0; i < Math.round(seconds / dt); i++) sim.stepBoat(s, { steer, motor: { throttle: 1 },
          gear: sailer ? { engine: 1 } : undefined, sheetTarget: sailer ? 1 : undefined }, water, dt);
      };
      go(12, 0);
      const straight = speed(s);
      let most = 0;
      for (let i = 0; i < 16; i++) { go(.25, 1); most = Math.max(most, Math.abs(s.rudder)); }
      return { straight, most, state: [s.x, s.y, s.theta, s.vx, s.vy] };
    } finally { delete sim.powerboat.tuning[id]; }
  };
  const plain = run();
  assert.deepEqual(run({ power: 1, steer: 1 }), plain);
  assert.ok(run({ power: 1.5 }).straight > plain.straight, 'more pull, more way');
  assert.ok(run({ steer: .5 }).most < plain.most, 'less steering, less lock');
});

test('motor power and sail power go to ten times and steering to two', () => {
  const P = sim.powerboat, c = sim.profiles.get('gummi'), laser = sim.profiles.get('laser');
  P.tuning.gummi = { power: 19, steer: 9 }; P.tuning.laser = { sail: 19 };
  try {
    assert.equal(P.pullOf(c), 10);
    assert.equal(P.steerFactor(c, 0), 2);
    assert.equal(P.sailOf(laser), 10);
    assert.equal(P.sailOf(c), 1, 'a motor boat has no sails to drive harder');
  } finally { delete P.tuning.gummi; delete P.tuning.laser; }
});

// At ten times every boat still keeps to sane numbers and stays afloat.
for (const [id, key] of [['rib', 'power'], ['mahogni', 'power'], ['ferry', 'power'], ['jetski', 'power'], ['laser', 'sail'], ['dinghy', 'sail'], ['yacht', 'sail']]) test(`${id} at ten times ${key} keeps finite numbers`, () => {
  const sailer = key === 'sail', water = env('easy');
  sim.powerboat.tuning[id] = { [key]: 10 };
  try {
    const s = sim.createBoat(id, { x: 0, y: -13000, theta: sailer ? 0 : 0, vx: 0, vy: 0 }, water);
    for (let i = 0; i < Math.round(30 / dt); i++) sim.stepBoat(s, { steer: 0, motor: { throttle: 1 }, difficulty: 'easy', helmHold: true }, water, dt);
    for (const v of [s.x, s.y, s.vx, s.vy, s.theta, s.heel, s.pitch]) assert.ok(Number.isFinite(v), `${id} ${v}`);
  } finally { delete sim.powerboat.tuning[id]; }
});
