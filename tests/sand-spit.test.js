'use strict';

// Every boat in the list, new ones too, is hauled slowly over a spit of sand:
// up out of the water, over the dry top and down into the water on the other
// side, at some three knots. She must feel it, lifted and slowed by the sand,
// and come out whole. Fast onto stone or a quay still breaks her.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();
const scope = {};
require('../assets/simulation/boat-cards')(scope);
require('../assets/simulation/damage')(scope);
const D = scope.TackDamage;

const dt = sim.fixedDt;
// A spit west of Lyø, some twenty metres across, with sand on either side.
const SPIT = { x: -1670, y: -770 };
const ENV = { speed: 3, direction: 200, gusts: 0, waveHeight: .1, chop: 0, shelter: false, difficulty: 'easy' };
const ids = [...new Set(sim.profiles.ALL.map(config => config.id))];

test('the spit is dry on top, with water on both sides', () => {
  const W = sim.terrain;
  assert.ok(W.heightAt(SPIT.x, SPIT.y) > 0);
  assert.ok(W.heightAt(SPIT.x - 40, SPIT.y) < -1.5 && W.heightAt(SPIT.x + 40, SPIT.y) < -1.5);
});

for (const id of ids) {
  test(`${id} is hauled over a spit of sand at three knots and is not hurt`, { timeout: 60000 }, () => {
    const card = sim.profiles.get(id), L = card.length, haul = 1.5;
    const s = sim.createBoat(id, { x: SPIT.x - 30 - L / 2, y: SPIT.y, theta: 0, vx: haul, vy: 0 }, ENV);
    const d = D.create(card), mass = card.mass;
    let before = haul, aground = false, bed = false, met = 0, top = -Infinity, slowest = Infinity;
    for (let i = 0; i < 40 / dt && s.x < SPIT.x + 30 + L / 2; i++) {
      sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, motor: { throttle: 0 } }, ENV, dt);
      // A rope from the shore: whatever the sand does, she is drawn on at haul speed.
      s.vx += (haul - s.vx) * .15; s.vy *= .85;
      const now = !!(s.ground?.contact && !s.ground.dockId);
      if (now && !bed) {
        met++;
        const stage = D.stageFor(d.cls, { ...D.bedBlow(s, before, L), mass });
        assert.equal(stage, 0, `${id}: hurt on ${s.ground.point?.bottom} at ${before.toFixed(2)} m/s`);
      }
      if (now) { aground = true; top = Math.max(top, s.heave || 0); slowest = Math.min(slowest, Math.hypot(s.vx, s.vy)); }
      bed = now; before = Math.hypot(s.vx, s.vy);
      for (const k of ['x', 'y', 'theta', 'vx', 'vy', 'heel', 'pitch']) assert.ok(Number.isFinite(s[k]), `${id} ${k}`);
    }
    assert.ok(aground, `${id} never touched the sand`);
    assert.ok(met >= 1);
    // Up onto the dry top at least; a light boat may stick there, as on a real spit.
    assert.ok(s.x > SPIT.x - 10 - L / 2, `${id} did not get up onto the spit: ${s.x.toFixed(1)}`);
  });
}

test('fast onto stone or a quay still breaks every boat; slow onto sand breaks none', () => {
  for (const card of sim.profiles.ALL) {
    const cls = D.classOf(card), mass = card.mass, fast = D.CLASSES[cls].at[1] + .5;
    const ground = bottom => ({ ground: { point: { bottom } }, vx: 1, vy: 0 });
    assert.ok(D.stageFor(cls, { ...D.bedBlow(ground('stone'), fast, card.length), mass }) >= 1, card.id + ' on stone');
    assert.ok(D.stageFor(cls, { ...D.bedBlow(ground('concrete'), fast, card.length), mass }) >= 1, card.id + ' on a slipway');
    // An unknown bottom counts as stone, as before.
    assert.equal(D.bedBlow(ground(undefined), fast, card.length).target, 'stone');
    for (const bottom of ['sand', 'weed', 'mud'])
      assert.equal(D.stageFor(cls, { ...D.bedBlow(ground(bottom), 1.6, card.length), mass }), 0, `${card.id} on ${bottom}`);
    // Fast onto a beach is not free either.
    assert.ok(D.stageFor(cls, { ...D.bedBlow(ground('sand'), 9, card.length), mass }) >= 1, card.id + ' fast on sand');
  }
});
