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

  // A summer day from Danish midnight to midnight (the clock is UTC).
  const day = F.danish(1.9e9).midnight;
  test(`${line.id}: she moves and turns smoothly through a whole summer day`, () => {
    const c = sim.profiles.get(line.boat);
    let before = null, fastest = 0, turn = 0, alongside = 0;
    for (let t = 0; t <= 86400 + 1; t += .5) {
      const p = F.at(line, day + t);
      for (const k of ['x', 'y', 'theta', 'vx', 'vy']) assert.ok(Number.isFinite(p[k]), `${k} at ${t}`);
      if (p.alongside) alongside++;
      if (before) {
        fastest = Math.max(fastest, Math.hypot(p.x - before.x, p.y - before.y) / .5);
        turn = Math.max(turn, Math.abs(wrap(p.theta - before.theta)) / .5);
      }
      before = p;
    }
    assert.ok(fastest < line.knots * .5144 * 1.05, `${fastest.toFixed(2)} m/s`);
    // A ferry turns at most some thirty degrees a second.
    assert.ok(turn < .55, `${(turn * 57.3).toFixed(1)} degrees a second`);
    assert.ok(alongside > 0, 'never alongside');
    // The day closes on itself: at night she lies at home.
    const a = F.at(line, day + 60), z = F.at(line, day + 86400 - 60);
    assert.equal(a.alongside, line.stops[0]); assert.equal(z.alongside, line.stops[0]);
    assert.ok(Math.hypot(a.x - z.x, a.y - z.y) < .01, 'the day does not close');
    assert.ok(c.length > 0);
  });

  test(`${line.id}: she leaves each harbour at the time printed, and never before`, () => {
    const hm = s => { const [h, m] = s.split(':').map(Number); return h * 3600 + m * 60; };
    for (const trip of line.trips) for (const [from, time] of trip) {
      const go = day + hm(time), lying = F.at(line, go - 1), gone = F.at(line, go + 30);
      assert.equal(lying.alongside, from, `alongside at ${from} before ${time}`);
      assert.equal(gone.alongside, null, `under way from ${from} after ${time}`);
    }
    // The next departures, from each harbour, are times printed.
    const printed = new Set(line.trips.flat().map(([from, time]) => from + ' ' + time));
    const list = F.departures(line, day + hm('09:13'));
    assert.equal(list.length, line.stops.length);
    for (const d of list) {
      const t = d.at - day, s = String(Math.floor(t / 3600)).padStart(2, '0') + ':' + String(Math.round(t % 3600 / 60)).padStart(2, '0');
      assert.ok(printed.has(d.from + ' ' + s), d.from + ' ' + s);
    }
  });
}

test('the Lyø ferry calls where the company prints: Avernakø first on the 8.00 and 16.00', () => {
  const line = F.LINES.find(l => l.id === 'lyo'), day = F.danish(1.9e9).midnight;
  assert.equal(F.at(line, day + 8 * 3600 + 120).alongside, null);
  const first = t => { for (let s = t; s < t + 3600; s += 20) { const p = F.at(line, day + s); if (p.alongside && p.alongside !== 'faaborg-havn') return p.alongside; } };
  assert.equal(first(8 * 3600 + 60), 'avernako-havn');
  assert.equal(first(10 * 3600 + 60), 'lyo-havn');
  assert.equal(first(16 * 3600 + 60), 'avernako-havn');
});

test('Danish time: summer and winter clocks both put midnight where Denmark has it', () => {
  const summer = F.danish(Date.UTC(2027, 6, 2, 22, 0) / 1000), winter = F.danish(Date.UTC(2027, 0, 2, 23, 0) / 1000);
  assert.equal(summer.t, 0); assert.equal(winter.t, 0);
});

test('a ferry a player sails herself is not sailed by the clock too', () => {
  const clock = 1.9e9;
  assert.equal(F.all(clock).length, F.LINES.length);
  const left = F.all(clock, ['ferry']);
  assert.ok(left.every(p => p.boat !== 'ferry') && left.length === F.LINES.length - 1);
});
