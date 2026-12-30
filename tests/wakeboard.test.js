'use strict';
// Wakeboard 23: a tow boat of 7.0 m with one V8 through a V-drive, ballast
// tanks, surf gates and a wedge.
const test = require('node:test'), assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const sim = createSimulation(), KNOT = .514444, D = Math.PI / 180;
const c = sim.profiles.get('wakeboard');
const env = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'hard' };
const boat = () => sim.createBoat('wakeboard', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, env);
const run = (s, seconds, control) => { for (let i = 0; i < seconds * 60; i++) sim.stepBoat(s, { trim: 0, difficulty: 'hard', helmHold: true, ...control }, env, sim.fixedDt); return s; };
const lie = (s, seconds, gear) => run(s, seconds, { steer: 0, motor: { throttle: 0 }, gear });
const knots = s => Math.hypot(s.vx, s.vy) / KNOT;
const sound = s => [s.x, s.y, s.theta, s.heave, s.heel, s.pitch, s.vx, s.vy, s.omega, ...s.motor.engines.map(e => e.rpm)].every(Number.isFinite);

test('she is the size of the boat she is drawn from, with one engine', () => {
  assert.equal(c.name, 'Wakeboard 23');
  assert.ok(Math.abs(c.length - 7) < .01 && Math.abs(c.beam - 2.6) < .01);
  assert.ok(c.mass >= 2300 && c.mass <= 2500, `${c.mass} kg with the driver`);
  assert.equal(c.ballast.max, 1700);
  assert.equal(c.ballast.tanks.reduce((sum, t) => sum + t.mass, 0), c.ballast.max);
  assert.equal(lie(boat(), 1).motor.engines.length, 1);
});

test('she floats level and lies still', () => {
  const s = lie(boat(), 20);
  assert.ok(Math.abs(s.pitch) < 2.5 * D && Math.abs(s.heel) < .5 * D, `pitch ${s.pitch / D}, heel ${s.heel / D}`);
  assert.ok(knots(s) < .3);
});

test('full tanks make her heavier by the water and put her deeper', () => {
  const empty = lie(boat(), 45), full = lie(boat(), 45, { ballast: 1 });
  assert.equal(full.gear.ballast, 1);
  assert.equal(full.wakeBallast, c.ballast.max);
  const added = (full.hydro.weight - empty.hydro.weight) / 9.81;
  assert.ok(Math.abs(added - c.ballast.max) < 5, `${added} kg more`);
  assert.ok(full.heave < empty.heave - .07, `heave ${empty.heave} to ${full.heave}`);
  assert.ok(full.pitch > empty.pitch, 'the aft lockers squat her a little');
  assert.ok(Math.abs(full.heel) < .5 * D);
  // And the pumps empty them again.
  lie(full, 45, {});
  assert.ok(!full.wakeBallast && Math.abs(full.hydro.weight - empty.hydro.weight) < 50);
});

test('the tanks fill over some fifteen seconds, not at once', () => {
  const s = lie(boat(), 5, { ballast: 1 });
  assert.ok(s.wakeBallast > .2 * c.ballast.max && s.wakeBallast < .5 * c.ballast.max, `${s.wakeBallast}`);
  lie(s, 15, { ballast: 1 });
  assert.equal(s.wakeBallast, c.ballast.max);
});

// The orders the Bølge button gives.
const WAVE = { ballast: 1, wedge: 1, surf: 1 };

test('ready for the wave her stern sits clearly deeper, at rest and at surf speed', () => {
  const stern = s => s.heave + c.hullSections[0][0] * Math.sin(s.pitch);
  const flat = lie(boat(), 40), wave = lie(boat(), 40, WAVE);
  assert.equal(wave.wakeBallast, c.ballast.max);assert.equal(wave.sternTrim, 1);assert.equal(wave.surfSide, 1);
  assert.ok(wave.pitch > flat.pitch + 3.5 * D, `rest trim ${flat.pitch / D} to ${wave.pitch / D}`);
  assert.ok(stern(wave) < stern(flat) - .2, `stern ${stern(flat)} to ${stern(wave)}`);
  const at = (throttle, gear) => run(lie(boat(), 30, gear), 45, { steer: 0, motor: { throttle }, gear });
  const plain = at(.37), surf = at(.62, WAVE);
  for (const s of [plain, surf]) assert.ok(knots(s) > 9.5 && knots(s) < 11.5, `${knots(s)} knots`);
  assert.ok(surf.pitch > plain.pitch + 3 * D, `under way ${plain.pitch / D} to ${surf.pitch / D}`);
  // Pressed again, the orders are taken back and she comes up.
  lie(wave, 45, {});
  assert.ok(!wave.wakeBallast && !wave.sternTrim && !wave.surfSide && wave.pitch < flat.pitch + .5 * D);
});

test('she makes some 36 knots empty and still planes with full tanks', () => {
  const empty = run(lie(boat(), 5), 45, { steer: 0, motor: { throttle: 1 } });
  assert.ok(knots(empty) > 33 && knots(empty) < 37, `empty ${knots(empty)}`);
  const full = run(lie(boat(), 35, { ballast: 1 }), 60, { steer: 0, motor: { throttle: 1 }, gear: { ballast: 1 } });
  assert.ok(knots(full) > 27 && knots(full) < knots(empty) - 2, `full ${knots(full)}`);
});

test('full tanks can be held at surf speed, a light boat at wakeboard speed', () => {
  const at = (throttle, ballast) => knots(run(lie(boat(), 35, { ballast }), 50, { steer: 0, motor: { throttle }, gear: { ballast } }));
  const surf = at(.57, 1), board = at(.5, .25);
  assert.ok(surf > 8.5 && surf < 12.5, `surf ${surf}`);
  assert.ok(board > 15 && board < 23, `wakeboard ${board}`);
});

test('the surf gate and the wedge are set by order, stay in range and stay finite', () => {
  for (const side of [-1, 1]) {
    const s = run(boat(), 25, { steer: 0, motor: { throttle: .6 }, gear: { surf: side, wedge: 1, ballast: 1 } });
    assert.equal(s.surfSide, side);assert.equal(s.sternTrim, 1);assert.ok(sound(s));
    const read = sim.gear.read(s, env);
    assert.equal(read.surf, side);assert.equal(read.wedge, 1);assert.ok(read.ballast > 0);
  }
  assert.equal(sim.gear.sanitize({ surf: 2 }), null);
  assert.equal(sim.gear.sanitize({ ballast: -1 }), null);
});

test('the wedge pulls her stern down when she moves', () => {
  const go = wedge => run(lie(boat(), 5), 40, { steer: 0, motor: { throttle: .45 }, gear: { wedge } });
  const up = go(0), down = go(1);
  assert.ok(down.pitch > up.pitch + .3 * D, `${up.pitch / D} to ${down.pitch / D}`);
});

test('a hard turn at full speed leans her in and does not roll her over', () => {
  for (const ballast of [0, 1]) {
    const s = run(lie(boat(), 35, { ballast }), 30, { steer: 0, motor: { throttle: 1 }, gear: { ballast } });
    let most = 0;
    for (let i = 0; i < 4 * 60; i++) { run(s, 1 / 60, { steer: 1, motor: { throttle: 1 }, gear: { ballast } }); most = Math.max(most, Math.abs(s.heel)); }
    assert.ok(!s.capsized && sound(s) && most < 35 * D, `heel ${most / D}`);
  }
});

test('she tows the tube with its riders', () => {
  const gear = { tube: true, tubeRiders: 2 };
  const s = run(boat(), 25, { steer: 0, motor: { throttle: .5 }, gear });
  const t = sim.gear.read(s, env).tube;
  assert.ok(t && [t.x, t.y, t.z, s.gear.tube.tension].every(Number.isFinite));
  assert.equal(t.riders.length, 2);
  assert.equal(t.riders.filter(r => r.on).length, 2);
  const behind = Math.hypot(t.x - s.x, t.y - s.y);
  assert.ok(behind > 15 && behind < 26, `${behind} m behind`);
  assert.ok(Math.hypot(s.gear.tube.vx, s.gear.tube.vy) > 5, 'the tube follows');
});

test('her engine has a voice of her own', () => {
  assert.match(require('node:fs').readFileSync(require.resolve('../assets/outboard-audio'), 'utf8'), /wakeboard:\{engine:'v8',engines:1/);
});
