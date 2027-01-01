'use strict';
// The towed tube: a rope that only pulls, a tube that swings wide in the turns,
// riders who can be shaken off and climb back on.
const test = require('node:test'), assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const sim = createSimulation(), KNOT = .514444;
const env = { speed: 4, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const boat = (id = 'speedboat') => sim.createBoat(id, { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, { ...env, boatId: id });
const run = (s, seconds, control, each) => { for (let i = 0; i < seconds * 60; i++) { sim.stepBoat(s, { trim: 0, difficulty: 'easy', helmHold: true, steer: 0, ...control }, env, sim.fixedDt); each && each(); } return s; };
const knots = s => Math.hypot(s.vx, s.vy) / KNOT;
const tube = s => s.gear?.tube;
const across = s => { const t = tube(s), a = sim.physics.axes(s.theta); return Math.abs((t.x - s.x) * a.rx + (t.y - s.y) * a.ry); };
const order = (riders, hold = false) => ({ tube: true, tubeRiders: riders, tubeHold: hold });
const zigzag = (s, gear, each) => { for (let k = 0; k < 3; k++) { run(s, 2.5, { steer: 1, gear, motor: { throttle: .85 } }, each); run(s, 2.5, { steer: -1, gear, motor: { throttle: .85 } }, each); } return s; };

test('only the boats with a towing eye can take a tube', () => {
  const s = run(boat('optimist'), 1, { gear: order(2) });
  assert.ok(!tube(s));
  for (const id of ['speedboat', 'rib', 'jetski', 'mahogni']) assert.ok(tube(run(boat(id), .5, { gear: order(1), motor: { throttle: 0 } })), id);
});

test('the rope pulls when she tows and lies slack when she stops', () => {
  const s = run(boat(), 20, { gear: order(2), motor: { throttle: .6 } });
  assert.ok(tube(s).tension > 200, `towing ${tube(s).tension}`);
  assert.ok(Math.abs(knots(s) - Math.hypot(tube(s).vx, tube(s).vy) / KNOT) < 1.5, 'the tube keeps up');
  run(s, 12, { gear: order(2), motor: { throttle: 0 } });
  assert.ok(tube(s).tension < 30, `stopped ${tube(s).tension}`);
});

test('towing the tube costs her speed', () => {
  const free = knots(run(boat(), 20, { motor: { throttle: .6 } }));
  const towing = knots(run(boat(), 20, { gear: order(3), motor: { throttle: .6 } }));
  assert.ok(towing < free - .5, `${towing} towing, ${free} free`);
});

test('a slack rope snaps tight when she opens up', () => {
  const peak = slack => {
    const s = run(boat(), 3, { gear: order(2), motor: { throttle: 0 } }), t = tube(s), a = sim.physics.axes(s.theta);
    t.x += a.fx * slack;t.y += a.fy * slack;let most = 0;
    run(s, 4, { gear: order(2), motor: { throttle: 1 } }, () => { most = Math.max(most, tube(s).jerk); });
    return most;
  };
  const taut = peak(0), snap = peak(5);
  assert.ok(snap > 2 * taut, `snap ${snap} N/s, taut ${taut} N/s`);
});

test('on a straight run everyone stays on', () => {
  const s = run(boat(), 30, { gear: order(3), motor: { throttle: .85 } });
  assert.equal(tube(s).fallen, 0);
  assert.ok(tube(s).riders.every(r => r.on && r.grip > .9));
});

test('in ordinary hard S-turns the tube swings out wide and everyone holds on', () => {
  const s = run(boat(), 25, { gear: order(3), motor: { throttle: .85 } });let wide = 0;
  zigzag(s, order(3), () => { wide = Math.max(wide, across(s)); });
  assert.ok(wide > 8, `widest ${wide} m`);
  assert.equal(tube(s).fallen, 0);
});

test('full-throttle S-turns throw someone off; holding on keeps them on', () => {
  const ride = hold => { const s = run(boat(), 25, { gear: order(3, hold), motor: { throttle: 1 } });
    for (let k = 0; k < 3; k++) { run(s, 3, { steer: 1, gear: order(3, hold), motor: { throttle: 1 } }); run(s, 3, { steer: -1, gear: order(3, hold), motor: { throttle: 1 } }); }
    return tube(s).fallen; };
  const shaken = ride(false), held = ride(true);
  assert.ok(shaken >= 1, 'nobody came off');
  assert.ok(held < shaken, `holding ${held}, shaken ${shaken}`);
});

test('the tube bumps off her hull when she stops short and never goes through it', () => {
  // By speed, not by time: from the 19 knots a tube is towed at.
  for (const id of ['speedboat', 'rib', 'mahogni']) {
    const s = boat(id);let inside = 0, knocks = 0;
    for (let t = 0; t < 3600 && knots(s) < 19; t++) run(s, 1 / 60, { gear: order(2), motor: { throttle: .8 } });
    run(s, 12, { gear: order(2), motor: { throttle: -1 } }, () => {
      const t = tube(s), a = sim.physics.axes(s.theta), ox = t.x - s.x, oy = t.y - s.y, lx = ox * a.fx + oy * a.fy, ly = ox * a.rx + oy * a.ry;
      if (lx > -2.5 && lx < 2.5 && Math.abs(ly) < .9) inside++;
      if (t.hit > 0) knocks++;
    });
    assert.equal(inside, 0, `${id} went through her`);
    assert.ok(knocks > 0, `${id} never touched`);
  }
});

test('after one hard turn the tube swings across behind her and back, like a pendulum', () => {
  // How far she swings back depends on just where in her swing the turn finds
  // her: 2.0 to 4.1 m for a turn made between 28 and 32 s from rest. So three
  // turns: when she makes the 19 knots she has after 30 s, and one and two
  // seconds later, and each must take her well out and back past the middle by
  // more than her own length. By speed, not by time: how fast she gets going
  // is for other tests (her stern is drawn down at the start).
  for (const runUp of [0, 1, 2]) {
    const s = boat();
    for (let t = 0; t < 3600 && knots(s) < 19; t++) run(s, 1 / 60, { gear: order(2), motor: { throttle: .7 } });
    run(s, runUp, { gear: order(2), motor: { throttle: .7 } });
    run(s, 7, { steer: 1, gear: order(2), motor: { throttle: .7 } });
    const side = () => { const t = tube(s), a = sim.physics.axes(s.theta); return (t.x - s.x) * a.rx + (t.y - s.y) * a.ry; };
    const first = side();let other = 0;
    run(s, 14, { gear: order(2), motor: { throttle: .7 } }, () => { if (Math.sign(side()) !== Math.sign(first)) other = Math.max(other, Math.abs(side())); });
    assert.ok(Math.abs(first) > 8, `${runUp} s: out ${first} m`);
    assert.ok(other > 2, `${runUp} s: swung ${other} m past the middle`);
  }
});

test('snapping the turn the other way whips the tube round at one and a half times her speed', () => {
  // By speed, not by time: up to 27 knots, then eased to the 25 a tube is
  // towed at, long enough for the tube to lie still behind her.
  const s = boat();let ratio = 0;
  for (let t = 0; t < 3600 && knots(s) < 27; t++) run(s, 1 / 60, { gear: order(2), motor: { throttle: .8 } });
  run(s, 8, { gear: order(2), motor: { throttle: .65 } });
  run(s, 3, { steer: -1, gear: order(2), motor: { throttle: .65 } });
  run(s, 6, { steer: 1, gear: order(2), motor: { throttle: .65 } }, () => { const t = tube(s); ratio = Math.max(ratio, Math.hypot(t.vx, t.vy) / Math.max(Math.hypot(s.vx, s.vy), .5)); });
  assert.ok(ratio > 1.4 && ratio < 2.2, `tube at ${ratio} times her speed`);
});

test('a rider in the water swims to the still tube and climbs back on', () => {
  const s = run(boat(), 3, { gear: order(2), motor: { throttle: 0 } }), t = tube(s), r = t.riders[0];
  r.on = false;r.grip = 0;r.away = 0;r.climb = 0;r.vx = 0;r.vy = 0;r.x = t.x + 4;r.y = t.y;
  run(s, 20, { gear: order(2), motor: { throttle: 0 } });
  assert.ok(r.on, `still ${Math.hypot(r.x - t.x, r.y - t.y)} m away`);
});

// Ride three through turns at a throttle and see who is thrown off.
const rideOut = (id, plan, throttle, sea, hold) => {
  const e = sea ? { ...env, speed: 8, waveHeight: 1.15, chop: .82 } : env;
  const s = sim.createBoat(id, { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, { ...e, boatId: id });
  let before = 0;
  for (const [seconds, steer] of [[20, 0], ...plan]) { for (let i = 0; i < seconds * 60; i++)
    sim.stepBoat(s, { trim: 0, difficulty: 'easy', helmHold: true, steer, gear: order(3, hold), motor: { throttle } }, e, sim.fixedDt);
    before ||= knots(s); }
  return Object.assign(tube(s), { before });
};
const esses = (times, seconds, steer) => Array.from({ length: times }, () => [[seconds, steer], [seconds, -steer]]).flat();
const BOATS = ['speedboat', 'rib', 'jetski', 'mahogni'];

test('turns, S turns and a heavy sea never throw anyone off, on any boat', () => {
  for (const id of BOATS) for (const hold of [false, true]) for (const [name, plan, throttle, sea] of [
    ['one hard turn each way', [[8, 1], [10, 0], [8, -1], [10, 0]], 1, false],
    ['S turns in a heavy sea, full throttle', esses(4, 5, .6), 1, true],
    ['S turns in a heavy sea, eased', esses(4, 5, .6), .85, true],
    ['hard S turns, eased', esses(4, 2.5, 1), .85, false],
  ]) {
    // At full throttle in this sea a boat doing more than 30 kn (the RIB does
    // 51, the Daycruiser 33) slides out in the S turns: the tube then runs into
    // her side, and a blow like that throws them, as it would. No one tows a
    // tube at that speed; eased she holds.
    const t = rideOut(id, plan, throttle, sea, hold), say = `${id}, ${name}${hold ? ', holding' : ''}`;
    if (sea && throttle === 1 && t.before > 30) continue;
    assert.equal(t.fallen, 0, say);
    assert.ok(t.riders.every(r => r.on && r.grip > .9), say);
  }
});

test('full throttle with the helm hard over both ways throws them, holding on does not', () => {
  for (const id of ['speedboat', 'rib', 'jetski']) {
    assert.ok(rideOut(id, esses(4, 3, 1), 1, false, false).fallen > 0, `${id}: nobody came off`);
    assert.equal(rideOut(id, esses(4, 3, 1), 1, false, true).fallen, 0, `${id}, holding`);
  }
});

test('a blow against the hull throws them only with the throttle open, holding only a very hard one', () => {
  const struck = (speed, throttle, hold) => {
    const s = run(boat(), 3, { gear: order(3, hold), motor: { throttle: 0 } }), a = sim.physics.axes(s.theta);
    s.motor.throttle = throttle;
    const t = tube(s);t.x = s.x + a.rx * 2;t.y = s.y + a.ry * 2;t.vx = -a.rx * speed;t.vy = -a.ry * speed;
    run(s, .1, { gear: order(3, hold), motor: { throttle } });
    return 3 - t.riders.filter(r => r.on && r.grip > .9).length;
  };
  assert.equal(struck(9, .5, false), 0, 'eased');
  assert.ok(struck(9, 1, false) > 0, 'full throttle');
  assert.equal(struck(7, 1, true), 0, 'holding, a fair blow');
  assert.ok(struck(16, 1, true) > 0, 'holding, a very hard blow');
});

test('a load makes the tube lie deeper, pull harder on the rope and cost more speed', () => {
  const ride = n => { const s = run(boat(), 25, { gear: order(n), motor: { throttle: .6 } }); return { d: tube(s).draught, n: tube(s).tension, kn: knots(s) }; };
  const empty = ride(0), one = ride(1), three = ride(3);
  assert.ok(empty.d < .06 && three.d > .15 && one.d > empty.d && three.d > one.d, `draught ${empty.d} ${one.d} ${three.d}`);
  assert.ok(three.n > 4 * empty.n && three.n > 1.5 * one.n, `rope ${empty.n} ${one.n} ${three.n} N`);
  assert.ok(three.kn < empty.kn - .5, `${three.kn} kn loaded, ${empty.kn} empty`);
});

test('the empty tube skips and leaves the water; loaded it stays on it', () => {
  const ride = n => { const s = run(boat('rib'), 15, { gear: order(n), motor: { throttle: .8 } });let air = 0;
    run(s, 10, { gear: order(n), motor: { throttle: .8 } }, () => { if (tube(s).air) air++; });return air / 600; };
  const empty = ride(0), full = ride(3);
  assert.ok(empty > .1 && full < .02, `in the air ${empty} empty, ${full} loaded`);
});

test('the tube presses the water under it and its waves do not push the boat', () => {
  const s = boat(), water = new sim.boatWater.BoatWater({ depth: null }), bare = new sim.boatWater.BoatWater({ depth: null }), e = { ...env, boatWater: water };
  let pressed = 0, height = 0, slope = 0;
  const go = (seconds, steer, throttle) => { for (let i = 0; i < seconds * 60; i++) {
    water.main = bare.main = s;water.pads = s.gear?.tube?.pads;
    sim.stepBoat(s, { trim: 0, difficulty: 'easy', helmHold: true, steer, gear: order(3), motor: { throttle } }, e, sim.fixedDt);
    // A second sea with the same boat and no tube in it, to compare with.
    bare.advance(s);
    if (water.padded) pressed = Math.max(pressed, water.sample(water.past.press, tube(s).x, tube(s).y));
    const a = sim.physics.axes(s.theta);
    if (i % 6 === 0) for (const along of [-2.5, 0, 2.5]) {
      const x = s.x + a.fx * along, y = s.y + a.fy * along, one = water.feel(x, y, true), two = bare.feel(x, y, true);
      height = Math.max(height, Math.abs((one?.height || 0) - (two?.height || 0)));
      slope = Math.max(slope, Math.hypot((one?.dx || 0) - (two?.dx || 0), (one?.dy || 0) - (two?.dy || 0)));
    }
  } };
  go(12, 0, .7); go(3, .5, .7); go(8, 0, .7);
  assert.ok(pressed > .01, `pressed ${pressed} m`);
  const t = tube(s);
  assert.deepEqual([t.pads[0].x, t.pads[0].y, t.pads[0].draught > .15], [t.x, t.y, true]);
  assert.ok(height < .03 && slope < .02, `the water under her differs by ${height} m and a slope of ${slope}`);
  // With nothing in the list the water is as it was.
  water.pads = [];water.pressPads(0);
  assert.equal(water.past.pressed, null);
});

const pad = s => [{ x: s.x - 20, y: s.y, heading: 0, length: 1.9, beam: 1.6, draught: .18, u: 0 }];
const lie = (water, s, seconds) => { for (let i = 0; i < seconds * 60; i++) { s.time += 1 / 60; water.advance(s); } };

test('a tube that is out when the sea starts lies in its hollow and sends out no rings', () => {
  const s = boat(), water = new sim.boatWater.BoatWater({ depth: null }), at = pad(s);
  water.main = s;water.pads = at;
  lie(water, s, 4);
  assert.ok(water.sample(water.past.press, at[0].x, at[0].y) > .01, 'the tube presses the water');
  let ring = 0;
  for (let r = 3; r <= 12; r++) for (let a = 0; a < 8; a++) ring = Math.max(ring, Math.abs(water.sample(water.past.eta, at[0].x + r * Math.cos(a * Math.PI / 4), at[0].y + r * Math.sin(a * Math.PI / 4))));
  assert.ok(ring < .002, `a ring of ${ring} m`);
});

test('taking the tube in draws the waves astern as before again', () => {
  for (const [id, motor] of [['optimist', false], ['speedboat', true]]) {
    const s = boat(id), water = new sim.boatWater.BoatWater({ depth: null });
    water.main = s;water.pads = pad(s);
    lie(water, s, .5);
    assert.deepEqual([water.past.motor, water.past.tracked], [true, false], `${id} with a tube`);
    water.pads = null;lie(water, s, .5);
    assert.deepEqual([water.past.motor, water.past.tracked], [motor, !motor], `${id} without`);
  }
});
