'use strict';
// The wash of a rotor on the water and on the boats (simulation/rotor-wash.js).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const sim = require('../assets/simulation/node').createSimulation();
const scope = {}; require('../assets/simulation/rotor-wash.js')(scope);
const W = scope.TackRotorWash, P = sim.physics, R = 3.83, G = 9.81;
const heli = over => ({ x: 0, y: 0, agl: 4, thrust: 622 * G, collective: .5, mass: 622, speed: 0, heading: 0, radius: R, time: 10, ...over });
const strength = over => { W.clear(); return W.set('t', heli(over))?.strength ?? 0; };
const still = { vx: 0, vy: 0, speed: 0 };
// The speed of the wash at rho radii east of the middle, mean of a turn of gusts.
const outAt = rho => { let sum = 0; for (let i = 0; i < 200; i++) sum += W.wind(still, rho * R, 0, 1, 10 + i * .0011).vx; return sum / 200; };

test('the wash comes of thrust and height: full under one diameter, gone at three', () => {
  const low = strength({ agl: 4 });
  assert.ok(low > .95 && low < 1.05, 'hover low ' + low);
  assert.ok(Math.abs(strength({ agl: 2 * R }) - low) < .01);
  const two = strength({ agl: 4 * R });
  assert.ok(two > .2 * low && two < .8 * low, 'two diameters ' + two);
  assert.equal(strength({ agl: 6 * R }), 0);
  assert.ok(strength({ thrust: 3000 }) < low, 'less lift, less wash');
  assert.equal(strength({ thrust: 0 }), 0);
});

test('the sheet along the water is fastest 1.7-1.8 radii out', () => {
  W.clear(); W.set('t', heli());
  let best = 0, where = 0;
  for (let rho = .2; rho < 5; rho += .05) { const v = outAt(rho); if (v > best) { best = v; where = rho; } }
  assert.ok(where >= 1.65 && where <= 1.85, 'peak at ' + where);
  assert.ok(best > 7 && best < 16, 'speed ' + best);
});

test('way on lays it astern and takes it away', () => {
  const hover = W.set('t', heli()), slow = W.set('t', heli({ speed: 6 }));
  assert.ok(slow.x < hover.x - 1, 'astern when flying east');
  assert.ok(slow.strength < hover.strength);
  assert.equal(strength({ speed: 18 }), 0);
});

test('it is nothing without a craft, when told no more, and for the craft itself', () => {
  W.clear();
  assert.equal(W.live(10), null);
  assert.equal(W.wind(still, 6, 0, 1, 10), still);
  W.set('t', heli());
  assert.ok(W.live(10.2));
  assert.equal(W.live(11), null);
  assert.equal(W.feel(6, 0, 11), null);
});

test('the gusts have no beat', () => {
  const values = []; for (let i = 0; i < 100; i++) values.push(W.pulse(1, i * .1));
  assert.ok(Math.max(...values) - Math.min(...values) > .3);
  assert.ok(values.every(Number.isFinite));
});

const env = { direction: 270, speed: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
function drift(id, wash, seconds = 8) {
  const e = { ...env, boatId: id };
  const W2 = sim.rotorWash; W2.clear();
  const s = sim.createBoat(id, { x: 6.7, y: 0, vx: 0, vy: 0, theta: Math.PI / 2 }, e), dt = sim.fixedDt;
  let heel = 0, heave = 0; const h0 = s.heave || 0;
  for (let i = 0; i < seconds / dt; i++) {
    if (wash) W2.set('t', heli({ time: s.time }));
    sim.stepBoat(s, { difficulty: 'easy', steer: 0, trim: 0, crewPose: 1 }, e, dt);
    heel = Math.max(heel, Math.abs(s.heel || 0)); heave = Math.max(heave, Math.abs((s.heave || 0) - h0));
  }
  W2.clear();
  assert.ok([s.x, s.y, s.heel, s.heave].every(v => v === undefined || Number.isFinite(v)), id);
  return { s, heel, heave };
}

test('a boat beside the helicopter is moved and set rocking', t => {
  for (const id of ['dinghy', 'rib', 'optimist']) {
    const calm = drift(id, false), blown = drift(id, true);
    // A sail can take her any way; a bare hull is blown straight away from the rotor.
    const moved = Math.hypot(blown.s.x - calm.s.x, blown.s.y - calm.s.y);
    t.diagnostic(`${id}: moved ${moved.toFixed(2)} m, heel ${(blown.heel * 57.3).toFixed(1)} deg, heave ${(blown.heave * 100).toFixed(1)} cm`);
    assert.ok(blown.heel > calm.heel + .01 || blown.heave > calm.heave + .01, id + ' rocks');
    assert.ok(moved > .2, id + ' moved ' + moved);
    if (id === 'rib') assert.ok(blown.s.x - calm.s.x > .2, 'pushed away');
    t.diagnostic(`${id} without: heel ${(calm.heel * 57.3).toFixed(1)} deg, heave ${(calm.heave * 100).toFixed(1)} cm`);
  }
});

test('a propeller low over the water blows on the surface astern, and on nothing else', () => {
  W.clear();
  const terne = over => W.prop('p', { x: 0, y: 0, agl: 1.6, thrust: 2500, radius: 1, speed: 0, heading: 0, pitch: 0, time: 10, ...over });
  const taxi = terne();
  assert.ok(taxi.excess > 25 && taxi.strength > .9, 'standing at power she blows hard');
  assert.ok(W.blast(taxi, 7, 0) > .3, 'a wedge of ruffled water astern');
  assert.equal(W.blast(taxi, -3, 0), 0, 'nothing ahead of her');
  assert.ok(W.blast(taxi, 7, 4) < .2 * W.blast(taxi, 7, 0), 'and little out to the side');
  assert.equal(terne({ thrust: 0 }), null, 'no pull, no blast');
  assert.equal(terne({ water: false }), null, 'nothing on land');
  assert.ok(terne({ agl: 3.5 }).strength < .7, 'it fades as she climbs');
  assert.equal(terne({ agl: 5.5 }), null, 'and is gone before three diameters');
  assert.ok(terne({ speed: 30 }).strength < .75 * terne().strength, 'way on thins it');
  assert.ok(W.blast(terne({ pitch: .2 }), 5, 0) > W.blast(terne(), 5, 0), 'nose up points it down at the water');
  terne();
  assert.equal(W.live(10), null, 'no rotor');
  assert.equal(W.wind(still, -7, 0, 1, 10), still, 'no wind on boats or sails');
  assert.equal(W.feel(-7, 0, 10), null, 'no water under a hull is moved');
  assert.ok(W.jet(10) && !W.jet(11), 'gone when no longer told of');
  W.clear('p');
  assert.equal(W.jet(10), null);
});

test('a craft under way leaves a ruffled strip that stays on the water and lies down', () => {
  W.clear();
  const at = (x, time, agl = 1.8) => W.prop('p', { x, y: 0, agl, thrust: 2300, radius: 1, speed: 20, heading: 0, time });
  for (let i = 0; i <= 50; i++) at(i * 2, 10 + i * .1);
  const full = W.trail(15).strength;
  at(101, 15.05, 3.8);
  assert.ok(W.trail(15.05).strength > .95 * full, 'a last faint blow as she lifts leaves the strip plain');
  const t = W.trail(15);
  assert.ok(t && t.strength > .3 && t.bx - t.ax > 50 && t.bx - t.ax <= 70.001, 'a long strip astern');
  assert.equal(at(102, 15.1, 8), null, 'gone up, she blows no more');
  const later = W.trail(19);
  assert.equal(later.bx, t.bx, 'the strip stays where it was made');
  assert.ok(later.strength < t.strength, 'and lies down');
  assert.equal(W.trail(25), null);
  at(0, 30); assert.ok(W.trail(30)); W.clear('p'); assert.equal(W.trail(30), null);
});
