'use strict';
// How much of propeller and exhaust is under water, and what the engine makes of it.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation(), dt = sim.fixedDt;
const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'hard' };
const make = (boat, env = calm) => sim.createBoat(boat, { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, env);
const step = (s, motor, env = calm, more = {}) => sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, helmHold: true, motor, ...more }, env, dt);
// Hangs in a crane at this height: only the machinery is free to move.
function hang(s, height, heel = 0) { Object.assign(s, { heave: height, heaveVelocity: 0, pitch: 0, pitchRate: 0, heel, heelRate: 0, vx: 0, vy: 0, omega: 0, theta: 0, x: 0, y: -13000 }); }
const hold = (s, seconds, height, motor, heel) => { for (let i = 0; i < seconds / dt; i++) { hang(s, height, heel); step(s, motor); } return s; };

for (const boat of ['rib', 'mahogni', 'jetski']) test(`the share under water follows the ${boat} smoothly up and down`, () => {
  const s = make(boat), e = () => s.motor.engines[0], seen = [];
  for (let h = -.2; h < 1.4; h += .01) { hold(s, dt, h, { throttle: 0 }); seen.push([h, e().under, e().exhaust]); }
  assert.equal(seen[0][1], 1); assert.equal(seen.at(-1)[1], 0); assert.equal(seen.at(-1)[2], 0);
  for (let i = 1; i < seen.length; i++) for (const k of [1, 2]) {
    assert.ok(seen[i][k] <= seen[i - 1][k] + 1e-9, 'never more on the way up');
    assert.ok(seen[i - 1][k] - seen[i][k] < .1, 'no leap at ' + seen[i][0].toFixed(2));
  }
  // Half the disc is dry when its middle lies in the surface.
  const middle = seen.find(v => v[1] <= .5); assert.ok(middle[1] > .40);
});

test('in the air there is no thrust and the revs run to the limiter; in the water she is heavy again', () => {
  for (const [boat, throttle, limit] of [['rib', 1, 6300], ['rib', .5, 6300], ['mahogni', .6, 4800], ['jetski', .55, 8000]]) {
    const s = make(boat), e = s => s.motor.engines[0]; hold(s, 5, 0, { throttle });
    const wet = e(s).rpm; assert.ok(e(s).thrust > 500, boat + ' pushes');
    let first = null; for (let i = 0; i < 2.5 / dt; i++) { hold(s, dt, 1.4, { throttle }); assert.ok(e(s).under === 0); if (i > 20) assert.equal(Math.abs(e(s).thrust) < 1e-9, true, boat + ' has no thrust in the air'); if (first == null && e(s).rpm > limit * .96) first = i * dt; }
    assert.ok(first != null && first < 1.6, `${boat} at ${throttle}: reaches the limiter after ${first} s`);
    assert.ok(e(s).rpm < limit * 1.03 && e(s).rpm > limit * .94, boat + ' is held there: ' + e(s).rpm);
    hold(s, .6, 0, { throttle }); assert.ok(e(s).rpm < wet + (limit - wet) * .45, `${boat} is pulled down again: ${e(s).rpm} from ${wet}`);
    hold(s, 2, 0, { throttle }); assert.ok(Math.abs(e(s).rpm / wet - 1) < .04, boat + ' is back where she was');
  }
});

test('an engine that idles or lies in neutral does not race when it comes up', () => {
  for (const boat of ['rib', 'mahogni', 'jetski']) {
    const s = make(boat), idle = s => s.motor.engines[0].rpm; hold(s, 2, 0, { throttle: 0 }); const before = idle(s);
    hold(s, 3, 1.4, { throttle: 0 }); assert.ok(Math.abs(idle(s) / before - 1) < .02, boat); assert.equal(s.motor.engines[0].cut, false);
  }
});

test('one of the RIB engines out of the water races alone', () => {
  const s = make('rib'); hold(s, 6, 0, { throttle: .7 }); const before = s.motor.engines.map(e => e.rpm);
  hold(s, 2.5, .60, { throttle: .7 }, .66);
  const [port, starboard] = s.motor.engines; assert.ok(port.under < .02 && starboard.under > .9);
  assert.ok(port.rpm > 6050, 'the free one: ' + port.rpm); assert.ok(Math.abs(starboard.rpm / before[1] - 1) < .05, 'the other works on: ' + starboard.rpm);
  assert.ok(Math.abs(port.thrust) < 1e-9 && starboard.thrust > 1000);
});

test('the revs hunt while the blades are half out', () => {
  const s = make('rib'), seen = []; hold(s, 6, 0, { throttle: .6 });
  const height = (() => { for (let h = .2; h < 1; h += .01) { hold(s, dt, h, { throttle: .6 }); if (s.motor.engines[0].under < .62) return h; } })();
  hold(s, 3, height, { throttle: .6 }); for (let i = 0; i < 3 / dt; i++) { hold(s, dt, height, { throttle: .6 }); seen.push(s.motor.engines[0].rpm); }
  assert.ok(Math.max(...seen) - Math.min(...seen) > 60, 'swings by ' + (Math.max(...seen) - Math.min(...seen)));
});

test('in a hop everything changes at once, but never by a leap', () => {
  // The largest step of a hop in a sea depends on just how she meets it: on
  // main .46 to .57 for throttles of .88 to .92 and three winds. A leap is the
  // propeller all under in one step and out in the next, near 1. So three runs,
  // each under .6.
  for (const throttle of [.88, .9, .92]) {
    const env = { ...calm, speed: 11, direction: 1, waveHeight: 1.6, chop: .6 }, s = make('rib', env); let last = null, out = 0, most = 0;
    for (let i = 0; i < 40 / dt; i++) {
      step(s, { throttle }, env); const e = s.motor.engines[0];
      if (last) { most = Math.max(most, Math.abs(e.under - last.under)); assert.ok(Math.abs(e.shown - last.shown) < 420, 'revs from ' + last.shown + ' to ' + e.shown); }
      if (e.under < .05) { out++; } last = { under: e.under, shown: e.shown };
    }
    assert.ok(out > 20, throttle + ': she leaves the water'); assert.ok(most < .6, throttle + ': most in one step: ' + most);
  }
});

test('the heavy diesels hardly race: a lifted ferry and a lifted yacht gain a few per cent and lose their thrust', () => {
  const f = make('ferry'); hold(f, 12, 0, { throttle: 1 }); assert.equal(f.motor.under, 1); const before = f.motor.diesels[0].rpm;
  hold(f, 4, 2.2, { throttle: 1 }); assert.equal(f.motor.under, 0); assert.equal(Math.abs(f.motor.thrust), 0);
  assert.ok(f.motor.diesels[0].rpm > before * 1.03 && f.motor.diesels[0].rpm < before * 1.08, 'the governor holds: ' + f.motor.diesels[0].rpm);
  const y = make('yacht'), run = (height, seconds) => { for (let i = 0; i < seconds / dt; i++) { hang(y, height); step(y, undefined, calm, { gear: { engine: 1 } }); } return y.gear.engine; };
  const low = { ...run(0, 8) }; assert.equal(low.under, 1); const high = run(1.9, 3); assert.equal(high.under, 0); assert.ok(high.shown > low.shown * 1.02 && high.shown < low.shown * 1.09); assert.ok(Math.abs(high.thrust) < 1e-9);
});
