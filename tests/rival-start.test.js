'use strict';
// The start of the computer boats: each has her own place on the line, waits
// behind it and crosses soon after the gun, and none is over early.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const Settings = require('../assets/settings.js');
const Rivals = require('../assets/rivals.js');

const dt = 1 / 60, GUN = 30;

function start({ boatId = 'laser', count, level = 'medium', direction = 225, seed = 0, until = 20 }) {
  const sim = createSimulation(), P = sim.physics;
  const env = { ...P.DEFAULT_ENV, boatId, difficulty: 'easy', speed: 6, direction, gusts: .1, waveHeight: .2, chop: .2, daylight: 'day', starters: count + 1 };
  const model = sim.Course.geometry.makeModel(env, sim.profiles.get(boatId), 'gates');
  const world = { time: 0, boatId, seaState: P.seaTarget(env) };
  P.advanceWaveProfile(world, env);
  const fleet = Rivals.create({ sim, env, model, boatId, count, level, world, gunTime: GUN, seed });
  fleet.learn(1e9);
  const early = new Set(), crossed = {};
  while (world.time < GUN + until) {
    world.time += dt;
    const own = Settings.advanceWind(world, env, dt, fleet.boats[0]?.state);
    P.advanceSea(world, own, dt);
    fleet.step(dt, { world, gunTime: GUN, env: own });
    for (const b of fleet.boats) {
      if (b.course.ocs) early.add(b.id);
      if (b.course.started && !b.course.ocs && crossed[b.id] === undefined) crossed[b.id] = world.time - GUN;
    }
  }
  return { fleet, model, early, crossed };
}

test('every computer boat has her own lane on the line, all on one tack', () => {
  const sim = createSimulation(), P = sim.physics;
  for (const boatId of ['laser', 'yacht', '29er']) {
    const env = { ...P.DEFAULT_ENV, boatId, speed: 6, direction: 225 };
    const boat = sim.profiles.get(boatId), model = sim.Course.geometry.makeModel(env, boat, 'gates');
    const places = Rivals.grid(model, boat, 8);
    assert.equal(places.length, 8, boatId);
    const width = Math.hypot(model.startLine.b.x - model.startLine.a.x, model.startLine.b.y - model.startLine.a.y);
    const taken = new Set();
    for (const p of places) {
      assert.ok(Math.abs(p.slot.lane) <= width / 2 - boat.beam, `${boatId}: lane inside the line`);
      assert.equal(p.slot.tack, places[0].slot.tack, `${boatId}: one tack`);
      const key = p.slot.row + ':' + p.slot.lane.toFixed(2);
      assert.ok(!taken.has(key), `${boatId}: one boat to a place`);
      taken.add(key);
    }
    // None waits on top of another.
    for (const a of places) for (const b of places) if (a !== b)
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > boat.length * 1.2, `${boatId}: room between waiting boats`);
  }
});

// Four have a lane each in the front row. Eight, on a line laid for nine,
// wait in two rows; the second sails through the wind shadow of the first.
// Keeping clear in good time (owner's choice B) spreads the four out: the last
// is over some 5-8 s later than before, at most 17 s.
for (const [count, limit] of [[4, 20], [8, 30]]) for (const direction of [225, 270]) {
  test(`${count} computer boats in wind from ${direction}°: all over the line within ${limit} s of the gun, none early and none touching`, () => {
    const { fleet, early, crossed } = start({ count, direction, seed: 1, until: limit + 1 });
    assert.equal(early.size, 0, 'over the line early: ' + [...early].join(', '));
    const late = fleet.boats.filter(b => !(crossed[b.id] <= limit)).map(b => `${b.id} ${crossed[b.id]?.toFixed(1) ?? 'never'}`);
    assert.deepEqual(late, [], 'late: ' + late.join(', '));
    // The front row is there at the gun.
    const first = Math.min(...Object.values(crossed));
    assert.ok(first < 4, `first over after ${first.toFixed(1)} s`);
    // No two boats touch from the countdown to a quarter of a minute after the gun.
    const touched = fleet.fouled.filter(f => f.rule !== '31' && f.time < GUN + 15).map(f => `${f.pair.join('/')} at ${(f.time - GUN).toFixed(1)} s, rule ${f.rule}`);
    assert.deepEqual(touched, [], 'touched at the start: ' + touched.join('; '));
  });
}
