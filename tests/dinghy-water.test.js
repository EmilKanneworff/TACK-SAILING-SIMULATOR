'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

const { BoatWater, STEP } = sim.boatWater;
const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const dt = sim.fixedDt, KNOT = .514444, G = 9.81;

test('a dinghy at rest lies on her marks and does not drift by herself', () => {
  const water = new BoatWater();
  const laser = () => sim.createBoat('laser', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, calm);
  const wet = laser(), dry = laser();
  const step = (s, field) => sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, helmHold: true, difficulty: 'easy' },
    field ? { ...calm, boatWater: field } : calm, dt);
  for (let i = 0; i < 20 / dt; i++) { step(wet, water); step(dry, null); }
  assert.ok(Math.hypot(wet.x - dry.x, wet.y - dry.y) < .05, 'drifts ' + Math.hypot(wet.x - dry.x, wet.y - dry.y));
  assert.ok(Math.abs(wet.heave - dry.heave) < .01, 'sits ' + (wet.heave - dry.heave));
  assert.ok(Math.abs(water.heightAt(6, -13000)) < .003, 'ripples ' + water.heightAt(6, -13000));
});

// A light hull pressed into the field along a track: `at(t)` gives its place
// and heading, or null once it is gone.
function tow(seconds, at) {
  const water = new BoatWater();
  water.centre(0, 0);
  const f = water.own;
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    f.press.fill(0); f.pressed = null;
    const hull = at(i * STEP);
    if (hull) water.stamp(f, { length: 4, beam: 1.4, volume: .4, ...hull });
    water.run(f, STEP);
  }
  return water;
}

test('the transverse waves behind a hull stand 2 pi v²/g apart at 5 and 8 knots', t => {
  for (const [knots, start] of [[5, -26], [8, -38]]) {
    const v = knots * KNOT, length = 2 * Math.PI * v * v / G, seconds = 62 / v + 2;
    const stern = start + v * seconds;
    const water = tow(seconds, time => ({ x: start + v * time, y: 0, theta: 0 }));
    // Along the track, from a length behind the hull. The wave between crests is
    // found by the best fit of one sine.
    const line = [];
    for (let x = stern - 4 - Math.max(12, 2.5 * length); x < stern - 4; x += .25) line.push([x, water.sample(water.own.eta, x, 0)]);
    const mean = line.reduce((sum, p) => sum + p[1], 0) / line.length;
    let best = 0, found = 0;
    for (let l = .5 * length; l < 2 * length; l += .01 * length) {
      let a = 0, b = 0;
      for (const [x, h] of line) { a += (h - mean) * Math.cos(2 * Math.PI * x / l); b += (h - mean) * Math.sin(2 * Math.PI * x / l); }
      if (Math.hypot(a, b) > best) { best = Math.hypot(a, b); found = l; }
    }
    t.diagnostic(`${knots} kn: found ${found.toFixed(2)} m, deep water ${length.toFixed(2)} m, ${(length / water.cell).toFixed(1)} cells a wave`);
    assert.ok(Math.abs(found / length - 1) < .2, `${knots} kn: ${found} against ${length}`);
  }
});

test('after a sharp turn the waves run off the old track and do not stand as a wall', t => {
  const v = 5 * KNOT, leg = 8, turn = -26 + v * leg;
  // East for eight seconds, then hard to port and north.
  const path = time => time < leg ? { x: -26 + v * time, y: 0, theta: 0 } : { x: turn, y: v * (time - leg), theta: Math.PI / 2 };
  // The highest wave on the old track and off to the side of it.
  const seen = after => {
    const water = tow(leg + after, path);
    const most = (from, to) => { let m = 0; for (let x = -22; x < turn - 6; x += .5) for (let y = from; y <= to; y += .5) m = Math.max(m, Math.abs(water.sample(water.own.eta, x, -y))); return m; };
    return { track: most(-1, 1), side: most(9, 14) };
  };
  const soon = seen(1), later = seen(7);
  t.diagnostic(`on the track ${(100 * soon.track).toFixed(1)} -> ${(100 * later.track).toFixed(1)} cm, 9-14 m beside it ${(100 * soon.side).toFixed(1)} -> ${(100 * later.side).toFixed(1)} cm`);
  assert.ok(later.track < .6 * soon.track, 'still standing on the track');
  assert.ok(later.side > later.track * .5, 'nothing has run off to the side');
});

test('the bow wave of a dinghy grows with speed and never stands steeper than breaking', () => {
  const scope = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/hull-water.js'), 'utf8'), scope);
  const bow = way => scope.SailingHullWater.prototype.bowWave(way, .15, .3);
  const heights = [.6, 1.3, 2.6, 4].map(bow);
  assert.ok(heights.every((h, i) => !i || h > heights[i - 1]), String(heights));
  assert.ok(heights[1] > .02 && heights[1] < .08, 'at 2.5 kn ' + heights[1]);
  assert.ok(heights[2] > .08 && heights[2] < .25, 'at 5 kn ' + heights[2]);
  for (const way of [.6, 1.3, 2.6, 4]) assert.ok(bow(way) <= .045 * 2 * Math.PI * way * way / G + 1e-9);
});
