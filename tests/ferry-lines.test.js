'use strict';

// The island ferries sail their lines by the clock (assets/simulation/ferry-lines.js).
// Every line, a new one too: her way lies in water deep and wide enough for
// her hull, she never jumps or spins from one second to the next, and she
// keeps her timetable.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();
const F = sim.ferries, W = sim.terrain;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

test('there are lines, each with a way for every leg', () => {
  assert.ok(F.LINES.length >= 2);
  for (const line of F.LINES) {
    assert.equal(line.legs?.length, line.stops.length, line.id);
    assert.ok(sim.profiles.get(line.boat), line.boat);
    for (const id of line.stops) assert.ok(F.berthOf(line, id), `${line.id}: no berth at ${id}`);
  }
});

for (const line of F.LINES) {
  test(`${line.id}: every way lies in water deep and wide enough for her hull`, () => {
    const c = sim.profiles.get(line.boat), b = F.build(line), bad = [];
    for (const [k, leg] of b.legs.entries()) for (let d = 0; d < leg.L; d += 2) {
      const [x, y] = leg.point(d);
      if (W.heightAt(x, y) > -(c.hullDepth + .3) || !W.dockClear(x, y, c.beam / 2 + .5)) bad.push([k, Math.round(x), Math.round(y)]);
    }
    assert.deepEqual(bad.slice(0, 5), [], `${bad.length} points`);
  });

  test(`${line.id}: she moves and turns smoothly over a whole period`, () => {
    const b = F.build(line), c = sim.profiles.get(line.boat), start = 1.9e9 - 1.9e9 % b.period;
    let before = null, fastest = 0, turn = 0, alongside = 0;
    for (let t = 0; t <= b.period + 1; t += .25) {
      const p = F.at(line, start + t);
      for (const k of ['x', 'y', 'theta', 'vx', 'vy']) assert.ok(Number.isFinite(p[k]), `${k} at ${t}`);
      if (p.alongside) alongside++;
      if (before) {
        fastest = Math.max(fastest, Math.hypot(p.x - before.x, p.y - before.y) / .25);
        turn = Math.max(turn, Math.abs(wrap(p.theta - before.theta)) / .25);
      }
      before = p;
    }
    assert.ok(fastest < line.knots * .5144 * 1.05, `${fastest.toFixed(2)} m/s`);
    // A ferry turns at most some thirty degrees a second.
    assert.ok(turn < .55, `${(turn * 57.3).toFixed(1)} degrees a second`);
    assert.ok(alongside > 0, 'never alongside');
    // The period closes on itself: where she ends is where she begins.
    const a = F.at(line, start), z = F.at(line, start + b.period);
    assert.ok(Math.hypot(a.x - z.x, a.y - z.y) < .01, 'the period does not close');
    assert.ok(b.round <= b.period && b.period % (line.every * 60) === 0);
    assert.ok(c.length > 0);
  });

  test(`${line.id}: she leaves each harbour when the timetable says`, () => {
    const b = F.build(line), now = 1.9e9 + 123, list = F.departures(line, now);
    assert.equal(list.length, line.stops.length);
    for (const d of list) {
      assert.ok(d.at >= now && d.at < now + b.period, d.from);
      const lying = F.at(line, d.at - 1), gone = F.at(line, d.at + 30);
      assert.equal(lying.alongside, d.from, `alongside at ${d.from} just before`);
      assert.equal(gone.alongside, null, `under way from ${d.from} just after`);
    }
  });
}

test('a ferry a player sails herself is not sailed by the clock too', () => {
  const clock = 1.9e9;
  assert.equal(F.all(clock).length, F.LINES.length);
  const left = F.all(clock, ['ferry']);
  assert.ok(left.every(p => p.boat !== 'ferry') && left.length === F.LINES.length - 1);
});
