'use strict';
// The sailor's own boat made fast at Faaborg's town quay while the ferry goes
// by, or drives her screw close off. Nothing but the water moves her.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const sim = require('../assets/simulation/node').createSimulation();

const P = sim.physics, Gear = sim.gear, D = Math.PI / 180, dt = sim.fixedDt;
const calm = { direction: 250, speed: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: true, difficulty: 'hard' };
// The quay runs north and south and has the sea west of it.
const QUAY = { x: 210.48, y: -99.74, theta: -1.7462 };
const ALONG = { x: Math.cos(QUAY.theta), y: Math.sin(QUAY.theta) }, OUT = { x: -.98466, y: .1745 };
const control = { difficulty: 'hard', steer: 0, trim: 0, sheetTarget: 0, crewPose: 1, rig: { mainDown: true, jibDown: true }, gear: { berth: true, fenders: true } };

const made = new Map();
function moor(id) {
  const env = { ...calm, boatId: id };
  if (!made.has(id)) {
    const s = sim.createBoat(id, { ...QUAY, vx: 0, vy: 0 }, env);
    for (let i = 0; i < 90 / dt; i++) sim.stepBoat(s, control, env, dt);
    assert.equal(Gear.read(s, env).berth.phase, 'fast', id);
    made.set(id, s);
  }
  return { s: structuredClone(made.get(id)), env };
}
// The ferry is carried along a given track, so that neither land nor her own
// helm decides where she goes. `at(t)` gives her place, speed and heading.
function watch(id, seconds, at, throttle) {
  const { s, env } = moor(id), water = new sim.boatWater.BoatWater({ depth: sim.boatWater.seaDepth() });
  const open = { ...calm, shelter: false, boatId: 'ferry' }, ferry = sim.createBoat('ferry', { ...at(0), x: s.x - 60, y: s.y }, open);
  water.main = s; water.peers = [ferry];
  const wet = { ...env, boatWater: water }, rest = { x: s.x, y: s.y, heave: s.heave, heel: s.heel }, log = [];
  for (let i = 1; i <= seconds / dt; i++) {
    const t = i * dt, place = at(t, rest);
    sim.stepBoat(ferry, { difficulty: 'easy', steer: 0, trim: 0, motor: { throttle: throttle(t) } }, open, dt);
    Object.assign(ferry, place, { omega: 0, time: s.time + dt });
    sim.stepBoat(s, control, wet, dt);
    const r = Gear.read(s, env), flow = water.currentAt(s.x, s.y, true);
    log.push({ t, away: Math.hypot(ferry.x - s.x, ferry.y - s.y), roll: Math.abs(s.heel - rest.heel) / D, heave: Math.abs(s.heave - rest.heave),
      move: Math.hypot(s.x - rest.x, s.y - rest.y), line: r.berth.lines.reduce((sum, l) => sum + l.tension, 0), fender: r.fenders.load,
      flow: flow ? Math.hypot(flow.x, flow.y) : 0 });
  }
  return { s, env, log };
}
const most = (log, key) => Math.max(...log.map(p => p[key]));
// Northward, 18 m off her side, at 5 m/s from 60 m short of her.
const passing = (t, rest = QUAY) => ({ x: rest.x + OUT.x * 18 + ALONG.x * (60 - 5 * t), y: rest.y + OUT.y * 18 + ALONG.y * (60 - 5 * t),
  vx: -5 * ALONG.x, vy: -5 * ALONG.y, theta: P.wrap(QUAY.theta + Math.PI) });

test('a moored boat rocks, tugs her lines and leans on her fenders only when the passing ferry\'s waves come', t => {
  const found = {};
  for (const id of ['yacht', 'rib']) {
    const { log } = watch(id, 34, passing, () => .8);
    const before = log.filter(p => p.t < 9), after = log.filter(p => p.t > 27);
    found[id] = { roll: most(log, 'roll'), heave: most(log, 'heave'), line: most(log, 'line'), fender: most(log, 'fender') };
    t.diagnostic(`${id}: roll ${found[id].roll.toFixed(1)} deg, heave ${(100 * found[id].heave).toFixed(0)} cm, lines ${found[id].line.toFixed(0)} N, fenders ${found[id].fender.toFixed(0)} N`);
    assert.ok(most(before, 'roll') < .2 && most(before, 'heave') < .01, id + ' lies still while the ferry is far off');
    assert.ok(found[id].roll > 2 && found[id].heave > .08, id + ' rocks');
    assert.ok(found[id].line > 4 * most(before, 'line'), id + ' tugs');
    assert.ok(most(after, 'roll') > .3, id + ' goes on for a while');
  }
  assert.ok(found.yacht.fender > 3000, 'the fenders take it');
  assert.ok(found.rib.heave > found.yacht.heave, 'the light boat rises the most');
});

test('the ferry giving gas close off drives its stream against a small boat', t => {
  // Her stern toward the quay, 20 m off the moored boat.
  const astern = (time, rest = QUAY) => ({ x: rest.x + OUT.x * 20, y: rest.y + OUT.y * 20, vx: 0, vy: 0, theta: Math.atan2(OUT.y, OUT.x) });
  for (const id of ['gummi', 'laser']) {
    const { log } = watch(id, 24, astern, time => time > 3 ? 1 : 0);
    t.diagnostic(`${id}: stream ${most(log, 'flow').toFixed(2)} m/s, pushed ${(100 * most(log, 'move')).toFixed(0)} cm`);
    assert.ok(most(log.filter(p => p.t < 3), 'move') < .005, id + ' lies still first');
    assert.ok(most(log, 'flow') > .4 && most(log, 'move') > .05, id);
  }
});
