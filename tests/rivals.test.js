'use strict';
// The computer boats of a race sailed alone, run without a browser.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createSimulation } = require('../assets/simulation/node');
const Settings = require('../assets/settings.js');
const Rivals = require('../assets/rivals.js');

const sim = createSimulation(), P = sim.physics, dt = 1 / 60;

function weather(boatId) {
  return { ...P.DEFAULT_ENV, boatId, difficulty: 'easy', speed: 6, direction: 225, gusts: .1, waveHeight: .2, chop: .2, daylight: 'day' };
}

// A whole race off Faaborg. Stuck: after the gun, not six metres further on.
function race({ boatId = 'laser', count = 4, level = 'medium', limit = 700, coarse = false }) {
  const env = weather(boatId), model = sim.Course.geometry.makeModel(env, sim.profiles.get(boatId), 'gates');
  const world = { time: 0, boatId, seaState: P.seaTarget(env) };
  P.advanceWaveProfile(world, env);
  const fleet = Rivals.create({ sim, env, model, boatId, count, level, world, gunTime: 30 });
  fleet.learn(1e9);
  const boats = fleet.boats.map(b => ({ b, x: 0, y: 0, since: 30, stuck: 0, peak: 0 }));
  // A player far off lets the boats be reckoned coarsely.
  const player = coarse ? { x: 1e4, y: 1e4, vx: 0, vy: 0, length: 4 } : null;
  for (let n = 0; world.time < limit && boats.some(q => q.b.time === null); n++) {
    world.time += dt;
    const own = Settings.advanceWind(world, env, dt, fleet.boats[0]?.state);
    P.advanceSea(world, own, dt);
    fleet.step(dt, { world, gunTime: 30, env: own, player, coarse });
    for (const q of boats) {
      const s = q.b.state;
      q.peak = Math.max(q.peak, Math.hypot(s.vx, s.vy));
      if (n % 30) continue;
      if (world.time < 30 || q.b.time !== null || Math.hypot(s.x - q.x, s.y - q.y) > 6) Object.assign(q, { x: s.x, y: s.y, since: Math.max(30, world.time) });
      q.stuck = Math.max(q.stuck, world.time - q.since);
    }
  }
  return { env, model, boats };
}

// The test helm of the browser tests, on the same course in the same weather.
function pilot(boatId, limit = 700) {
  const scope = { SailPhysics: P, SailingBoats: sim.profiles, Math };
  scope.globalThis = scope;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../scripts/course-pilot.js'), 'utf8'), scope);
  const env = { ...weather(boatId), crewPose: 2 }, model = sim.Course.geometry.makeModel(env, sim.profiles.get(boatId), 'gates');
  const course = new sim.Course(env, 'course', 'gates', model);
  course.storage = false;
  const state = sim.createBoat(boatId, { ...model.spawn, vx: 0, vy: 0, crewSide: -1 }, env);
  course.beginCountdown(0, state);
  const helm = scope.FriVindCoursePilot(course, env.direction, { retry: true });
  let peak = 0;
  for (let t = dt; t < limit && !course.finished; t += dt) {
    const before = { x: state.x, y: state.y, theta: state.theta, heel: state.heel, pitch: state.pitch, capsized: state.capsized, recovering: state.recovering };
    sim.stepBoat(state, helm.control(state, t * 1000), env, dt);
    course.update(before, state, dt, { nowMs: t * 1000 });
    peak = Math.max(peak, Math.hypot(state.vx, state.vy));
  }
  return { time: course.finished ? course.time : null, peak };
}

// The fastest the same boat goes on any heading with the test helm's sheet.
function fastest(boatId) {
  const env = { ...weather(boatId), crewPose: 2 }, wind = (90 - env.direction) * P.DEG;
  let top = 0;
  for (let twa = 60; twa <= 180; twa += 20) {
    const theta = wind + twa * P.DEG, sheet = twa < 75 ? .72 : twa < 132 ? .43 : .18;
    const state = sim.createBoat(boatId, { x: 0, y: -13000, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta), sheet, crewSide: -1 }, env);
    for (let t = 0; t < 90; t += dt) {
      sim.stepBoat(state, { steer: P.clamp(2 * P.wrap(state.theta - theta) + 1.5 * state.omega, -1, 1), trim: 0, sheetTarget: sheet, crewPose: 2, difficulty: 'easy' }, env, dt);
      top = Math.max(top, Math.hypot(state.vx, state.vy));
    }
  }
  return top;
}

const report = run => run.boats.map(q => `${q.b.name} ${q.b.level} ${q.b.time?.toFixed(1) ?? 'ikke i mål'} s, længst fast ${q.stuck.toFixed(0)} s, top ${q.peak.toFixed(2)} m/s`).join('\n');

const reference = pilot('laser'), ceiling = Math.max(reference.peak, fastest('laser'));
for (const level of ['easy', 'medium', 'hard']) {
  test(`four ${level} computer boats sail the course off Faaborg without sitting stuck`, t => {
    const run = race({ level });
    t.diagnostic(`testenes styrmand: ${reference.time?.toFixed(1)} s, top ${reference.peak.toFixed(2)} m/s; hurtigste kurs ${ceiling.toFixed(2)} m/s\n${report(run)}`);
    for (const q of run.boats) {
      assert.ok(q.b.time !== null, report(run));
      assert.ok(q.stuck <= 20, report(run));
      // The same physics: no boat goes faster than she does under another helm.
      assert.ok(q.peak <= ceiling * 1.1, report(run) + ' · loft ' + ceiling.toFixed(2));
    }
  });
}

for (const level of ['easy', 'medium', 'hard']) {
  test(`with eight ${level} computer boats none goes more than 20 s without getting anywhere`, t => {
    const run = race({ level, count: 8 });
    t.diagnostic(report(run));
    for (const q of run.boats) {
      assert.ok(q.b.time !== null, report(run));
      assert.ok(q.stuck <= 20, report(run));
    }
  });
}

test('boats reckoned at half rate far from the player still finish', t => {
  const run = race({ coarse: true });
  t.diagnostic(report(run));
  for (const q of run.boats) assert.ok(q.b.time !== null, report(run));
});

test('none, four and eight can be chosen, and never more', () => {
  for (const [asked, got] of [[0, 0], [4, 4], [8, 8], [20, 8]]) {
    const env = weather('laser'), model = sim.Course.geometry.makeModel(env, sim.profiles.get('laser'), 'gates');
    const world = { time: 0, boatId: 'laser', seaState: P.seaTarget(env) };
    P.advanceWaveProfile(world, env);
    const fleet = Rivals.create({ sim, env, model, boatId: 'laser', count: asked, world, gunTime: 30, calibrate: false });
    assert.equal(fleet.boats.length, got);
    // None lies on top of another at the start.
    for (const a of fleet.boats) for (const b of fleet.boats) if (a !== b) assert.ok(Math.hypot(a.state.x - b.state.x, a.state.y - b.state.y) > 4);
  }
});

test('the helm gives only what a player gives and leaves the boat alone', () => {
  const Helm = require('../assets/rival-helm.js'), env = weather('laser');
  const model = sim.Course.geometry.makeModel(env, sim.profiles.get('laser'), 'gates');
  const course = new sim.Course(env, 'course', 'gates', model);
  const state = sim.createBoat('laser', { ...model.spawn, vx: 0, vy: 0 }, env);
  course.beginCountdown(0, state);
  const helm = Helm.createHelm({ sim, boatId: 'laser', course });
  const before = JSON.stringify([state.x, state.y, state.theta, state.vx, state.vy, state.rudder, state.sheet]);
  const control = helm.control(state, env, { now: 40, dt });
  assert.equal(JSON.stringify([state.x, state.y, state.theta, state.vx, state.vy, state.rudder, state.sheet]), before);
  assert.ok(Math.abs(control.steer) <= 1 && Math.abs(control.trim) <= 1);
});
