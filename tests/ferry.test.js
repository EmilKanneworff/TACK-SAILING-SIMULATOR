'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { WebSocket } = require('ws');
const protocol = require('../assets/live-protocol');

// Berths belong to the chart in the simulation's private scope. Keep hold of
// that scope, and lay two berths in deep open water.
const chartPath = require.resolve('../assets/sea-chart');
const installChart = require(chartPath);
let scope;
require.cache[chartPath].exports = target => { installChart(target); scope = target; };
const sim = require('../assets/simulation/node').createSimulation();
require.cache[chartPath].exports = installChart;
const HOME = { x: 0, y: -13000, heading: 0 }, ISLAND = { x: 0, y: -13200, heading: 0 };
for (const port of scope.SeaChart.ports) delete port.ferryBerth;
scope.SeaChart.ports.find(p => p.id === 'faaborg-havn').ferryBerth = HOME;
scope.SeaChart.ports.find(p => p.id === 'bjorno-havn').ferryBerth = ISLAND;

const Room = require('../assets/simulation/live-room')(sim, require('../assets/settings'), require('../assets/course-editor-model'));
const KNOT = .514444, D = Math.PI / 180, dt = sim.fixedDt;
const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'hard' };
// The figures below are the real ship's. The owner asked for much more force and
// wheel, so they are measured without it; the new handling has its own test.
const model = sim.profiles.get('ferry'), handling = model.handling, times = { ...model.propulsion };
const asBuilt = () => { model.handling = { power: 1, steer: 1 }; Object.assign(model.propulsion, { spoolSeconds: 4, reverseSeconds: 3 }); };
const asTuned = () => { model.handling = handling; Object.assign(model.propulsion, { spoolSeconds: times.spoolSeconds, reverseSeconds: times.reverseSeconds }); };
asBuilt();
const ferry = (initial = {}, env = calm) => sim.createBoat('ferry', { x: 0, y: -13000, theta: 0, vx: 0, vy: 0, ...initial }, env);
const speed = s => Math.hypot(s.vx, s.vy) / KNOT;
const ahead = s => (s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta)) / KNOT;
const copy = s => structuredClone(s);
function sail(s, seconds, motor, { steer = 0, env = calm, each } = {}) {
  for (let i = 1; i <= Math.round(seconds / dt); i++) {
    sim.stepBoat(s, { steer, trim: 0, crewPose: 2, helmHold: true, motor }, env, dt);
    each?.(s, i * dt);
  }
  return s;
}
function numbers(value, path = 'state') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), path);
  else if (value && typeof value === 'object') for (const key of Object.keys(value)) numbers(value[key], path + '.' + key);
}
const between = (value, low, high, what) => assert.ok(value >= low && value <= high, `${what}: ${value} is outside ${low} to ${high}`);
// Full speed on a straight course, shared by the tests that start from it.
const cruising = sail(ferry(), 45, { throttle: 1 });

test('the ferry floats level and stays put with the engine idling', () => {
  const s = sail(ferry(), 20, {});
  numbers(s.motor, 'motor');
  between(Math.abs(s.heave), 0, .05, 'heave in metres');
  between(Math.abs(s.heel / D), 0, .2, 'heel');
  between(Math.abs(s.pitch / D), 0, .3, 'trim');
  assert.ok(speed(s) < .02);
});

test('a rough sea neither capsizes the ferry nor breaks the numbers', () => {
  const env = { ...calm, speed: 12, direction: 230, gusts: .3, waveHeight: 1.1, chop: .5 };
  let heel = 0;
  const s = sail(ferry({}, env), 40, { throttle: 1 }, { env, each: b => { heel = Math.max(heel, Math.abs(b.heel / D)); } });
  for (const key of ['x', 'y', 'vx', 'vy', 'theta', 'heel', 'pitch', 'heave', 'omega']) assert.ok(Number.isFinite(s[key]), key);
  assert.equal(s.capsized, false);
  between(heel, 1, 14, 'greatest heel');
});

// The owner wants her big and heavy, and steady in the harbour.
test('in the harbour she hardly leans, however the wheel is thrown over', () => {
  let heel = 0;
  const swing = t => t < 6 ? 0 : Math.floor((t - 6) / 4) % 2 ? -1 : 1, s = ferry({ y: -2600 });
  for (let i = 0; i < 26 * 60; i++) { sail(s, 1 / 60, { throttle: .4 }, { steer: swing(i / 60) }); heel = Math.max(heel, Math.abs(s.heel / D)); }
  between(heel, .2, 1.7, 'heel with the wheel over and over at four knots');
});
test('gusts in the harbour move her less than a degree, and a push dies without a second roll', () => {
  const env = { ...calm, speed: 10, direction: 250, gusts: .4, waveHeight: .8, chop: .35, shelter: true };
  let heel = 0, pitch = 0;
  sail(ferry({ x: -14, y: 96, theta: .9 }, env), 30, {}, { env, each: b => { heel = Math.max(heel, Math.abs(b.heel / D)); pitch = Math.max(pitch, Math.abs(b.pitch / D)); } });
  assert.ok(heel < 1 && pitch < .5, `${heel} and ${pitch}`);
  const s = sail(ferry(), 5, {});let back = 0;s.heel = 3 * D;sail(s, 10, {}, { each: b => { back = Math.min(back, b.heel / D); } });
  assert.ok(back > -.3 && Math.abs(s.heel / D) < .1, `she swings ${back} the other way`);
});

test('each step on the engine order gives its own speed', () => {
  // Measured 4.2, 5.9, 7.2 and 8.4 knots ahead.
  for (const [throttle, low, high] of [[.25, 3.6, 4.8], [.5, 5.2, 6.5], [.75, 6.6, 7.8]])
    between(ahead(sail(ferry(), throttle < .5 ? 60 : 45, { throttle })), low, high, 'speed at ' + throttle);
  between(ahead(cruising), 7.2, 8.6, 'full speed');
});

test('she gathers way slowly and carries it for a long time', () => {
  const reached = {};
  sail(ferry(), 30, { throttle: 1 }, { each: (s, t) => { for (const kn of [1, 6]) if (!reached[kn] && speed(s) >= kn) reached[kn] = t; } });
  // Measured 3.5 s to 1 knot and 8 s to 6 knots.
  assert.ok(reached[1] > 2.5, 'one knot after ' + reached[1]);
  between(reached[6], 6.5, 14, 'seconds to 6 knots');

  const coast = {}, from = cruising;
  sail(copy(from), 80, { throttle: 0 }, { each: (s, t) => {
    for (const kn of [4, 2]) if (!coast[kn] && speed(s) < kn) coast[kn] = { t, way: Math.hypot(s.x - from.x, s.y - from.y) };
  } });
  // Measured 15 s and 44 m to 4 knots, 44 s and 85 m to 2 knots.
  assert.ok(coast[4].t > 12 && coast[4].way > 38, JSON.stringify(coast));
  assert.ok(coast[2].t > 38 && coast[2].way > 75, JSON.stringify(coast));
});

test('full astern takes several lengths to stop her, through neutral', () => {
  const s = copy(cruising), from = cruising;
  let stopped, wrongWay = 0;
  sail(s, 45, { throttle: -1 }, { each: (b, t) => {
    if (stopped) return;
    if (b.motor.shaft > 0) wrongWay = t;
    if (ahead(b) <= 0) stopped = { t, way: Math.hypot(b.x - from.x, b.y - from.y) };
  } });
  // Measured 11 s and 30 m, 2.4 lengths. The shaft needs 4 s to run down.
  between(wrongWay, 2.4, 4.5, 'seconds before the shaft reverses');
  assert.ok(stopped, 'she never stopped');
  between(stopped.t, 9, 20, 'stopping time');
  between(stopped.way, 25, 60, 'stopping distance');
});

test('the rudder and the hull answer the wheel slowly', () => {
  const s = copy(cruising), start = s.theta, at = {};
  sail(s, 4, { throttle: 1 }, { steer: 1, each: (b, t) => { at[Math.round(t * 60)] = { rudder: Math.abs(b.rudder / D), rate: Math.abs(b.omega / D), turned: Math.abs(b.theta - start) / D }; } });
  // Eighteen degrees of rudder a second.
  between(at[60].rudder, 15, 20, 'rudder after 1 s');
  between(at[120].rudder, 30, 35.1, 'rudder after 2 s');
  assert.ok(at[60].turned < 2.5 && at[60].rate < 6, JSON.stringify(at[60]));
  assert.ok(at[180].rate > 1.08 * at[120].rate, 'the turn is still building after 3 s');
  // Letting go of the wheel does not end the turn: measured 15 degrees more.
  const wheel = s.theta, rate = Math.abs(s.omega);
  sail(s, 1, { throttle: 1 });
  assert.ok(Math.abs(s.omega) > .5 * rate, 'she is still swinging a second later');
  sail(s, 5, { throttle: 1 });
  assert.ok(Math.abs(s.theta - wheel) / D > 10, 'swing after the wheel was released ' + Math.abs(s.theta - wheel) / D);
});

// Her own mass and the water turning with her carry the swing on.
test('she swings on after the rudder is back amidships', () => {
  const s = sail(copy(cruising), 20, { throttle: 1 }, { steer: 1 }), side = Math.sign(s.omega);
  let midships, carry = 0;
  sail(s, 12, { throttle: 1 }, { each: b => {
    if (midships === undefined && Math.abs(b.rudder) < .2 * D) midships = b.theta;
    if (midships !== undefined) carry = Math.max(carry, side * (b.theta - midships) / D);
  } });
  assert.ok(carry > 1, `only ${carry.toFixed(2)} degrees`);
});

test('the helmsman stops the swing at harbour speed when the wheel is let go', () => {
  const env = { ...calm, helmHold: true }, motor = { throttle: .3 };
  const s = sail(ferry({}, env), 9, motor, { env, steer: 1 }), let_go = s.theta;
  assert.ok(Math.abs(let_go) / D > 25, 'turned ' + let_go / D);
  sail(s, 10, motor, { env });
  // Measured 13 degrees; without the helmsman she turned 22 and more.
  between(Math.abs(s.theta - let_go) / D, 3, 18, 'swing after release');
  assert.ok(Math.abs(s.omega) / D < .8, 'still swinging ' + s.omega / D);
});

test('the course hold never steers against the skipper', () => {
  const env = { ...calm, helmHold: true };
  let most = 0;
  sail(ferry({}, env), 12, { throttle: 0, bow: 1 }, { env, each: b => { most = Math.max(most, Math.abs(b.rudder / D)); } });
  assert.ok(most < .5, 'rudder against the bow thruster: ' + most);
  sail(ferry({}, env), 12, { throttle: -.5 }, { env, each: b => { most = Math.max(most, Math.abs(b.rudder / D)); } });
  assert.ok(most < .5, 'rudder while backing: ' + most);
});

test('the bow thruster turns her at rest and still helps at full speed', () => {
  const turned = (from, bow, throttle) => { const s = copy(from); sail(s, 15, { throttle, bow }); return (s.theta - from.theta) / D; };
  const still = ferry(), right = turned(still, 1, 0), left = turned(still, -1, 0);
  // Measured 65 degrees in 15 s from rest.
  between(Math.abs(right), 45, 85, 'turn from rest');
  assert.ok(right < 0 && left > 0, 'positive is to starboard');
  assert.ok(Math.abs(right + left) < 1, 'both ways alike');
  const under = turned(cruising, 1, 1) - turned(cruising, 0, 1);
  between(Math.abs(under), 8, Math.abs(right) / 2, 'turn at full speed');
  assert.ok(under < 0, 'the same way as at rest');
});

test('going astern the wheel stays the wheel and pulls the stern to that side', () => {
  const swing = steer => { const s = sail(ferry(), 10, { throttle: -.5 }), from = s.theta; sail(s, 12, { throttle: -.5 }, { steer }); return { turned: (s.theta - from) / D, rudder: s.rudder / D, target: s.helmTarget / D }; };
  const starboard = swing(1), middle = swing(0), port = swing(-1);
  assert.ok(starboard.rudder > 20 && port.rudder < -20, JSON.stringify({ starboard, port }));
  assert.ok(starboard.turned > middle.turned + 15, 'stern to starboard, bow to port ' + JSON.stringify({ starboard, middle }));
  assert.ok(port.turned < middle.turned - 15, JSON.stringify({ port, middle }));
});

test('the lowest notches move her at a walking pace', () => {
  between(ahead(sail(ferry(), 60, { throttle: .1 })), 1, 2.2, 'speed at the first notch');
});

test('the propeller walks the stern round when going astern', () => {
  const s = sail(ferry(), 20, { throttle: -1 });
  // Measured 11 degrees and 5.8 knots astern after 20 s with the rudder amidships.
  assert.ok(ahead(s) < -3);
  between(Math.abs(s.theta / D), 5, 30, 'swing astern');
  assert.ok(Math.abs(s.theta) > 3 * Math.abs(sail(ferry(), 20, { throttle: 1 }).theta), 'much stronger than ahead');
});

test('the ramp takes nine seconds and stays up at speed', () => {
  const s = ferry();
  let down, up;
  sail(s, 10, { ramp: true }, { each: (b, t) => { if (!down && b.motor.ramp === 1) down = t; } });
  sail(s, 10, { ramp: false }, { each: (b, t) => { if (!up && b.motor.ramp === 0) up = t; } });
  between(down, 8.9, 9.1, 'seconds down');
  between(up, 8.9, 9.1, 'seconds up');
  const fast = sail(copy(cruising), 2, { throttle: 1, ramp: true });
  assert.deepEqual([fast.motor.ramp, fast.motor.notice], [0, 'ramp-speed']);
});

test('the lines only go ashore close to a berth, slowly and lined up', () => {
  const lines = initial => sail(ferry(initial), .1, { moor: true }).motor;
  for (const far of [{ x: 5 }, { vx: 1 }, { theta: 35 * D }]) {
    const m = lines(far);
    assert.deepEqual([m.moored, m.notice], [null, 'moor-far'], JSON.stringify(far));
  }
  assert.equal(lines({ x: 4 }).moored, 'faaborg-havn');
  const s = sail(ferry({ x: 2, y: -12998, theta: 10 * D }), 20, { moor: true });
  assert.ok(Math.hypot(s.x - HOME.x, s.y - HOME.y) < .3 && Math.abs(s.theta) < 2 * D, 'hauled in to the berth');
  // The lines give under full power, but they hold: measured 1.8 m.
  sail(s, 20, { moor: true, throttle: 1 });
  assert.equal(s.motor.moored, 'faaborg-havn');
  assert.ok(Math.hypot(s.x - HOME.x, s.y - HOME.y) < 3);
  sail(s, dt, { moor: false });
  assert.equal(s.motor.moored, null);
});

test('passengers and cars cross one at a time, with lines ashore and the ramp down', () => {
  for (const order of [{ ramp: true }, { moor: true }]) {
    const m = sail(ferry(), 12, order).motor;
    assert.deepEqual([m.passengers, m.car, m.lastPort], [0, false, null], JSON.stringify(order));
  }
  const s = ferry();
  const watch = seconds => {
    const steps = [];
    let before = s.motor?.passengers ?? 0, time = 0;
    sail(s, seconds, { moor: true, ramp: true }, { each: (b, t) => {
      if (b.motor.passengers !== before) {
        assert.equal(Math.abs(b.motor.passengers - before), 1);
        assert.ok(b.motor.ramp >= .98);
        steps.push(t - time);
        time = t;
      }
      before = b.motor.passengers;
    } });
    for (const gap of steps.slice(1)) assert.ok(gap > .75, 'gap ' + gap);
  };
  const waiting = scope.SailingFerry.crowd('faaborg-havn', 0).passengers;
  watch(10 + waiting * .85);
  assert.equal(s.motor.passengers, waiting);
  assert.equal(s.motor.waiting['faaborg-havn'].passengers, 0);
  assert.ok(s.pitch > ferry().pitch, 'they weigh down the stern');
  // Cross to the island. Everybody leaves before anybody new boards.
  sail(s, 10, { moor: false, ramp: false });
  Object.assign(s, { x: ISLAND.x, y: ISLAND.y, vx: 0, vy: 0, theta: 0, omega: 0 });
  watch(9.5 + waiting * .82);
  assert.equal(s.motor.delivered, waiting);
  assert.equal(s.motor.trips, 1);

  const third = ferry();
  third.motor = { ...scope.SailingFerry.create(), trips: 2 };
  assert.equal(scope.SailingFerry.crowd('faaborg-havn', 2).car, true);
  let aboard;
  sail(third, 18, { moor: true, ramp: true }, { each: (b, t) => { if (!aboard && b.motor.car) aboard = t; } });
  between(aboard, 14, 16, 'the car needs six seconds after the ramp has landed');
  assert.equal(third.motor.passengers, 0, 'a car fills the deck');
});

test('the same orders give exactly the same voyage', () => {
  const env = { ...calm, speed: 9, gusts: .4, waveHeight: .6, chop: .4, windSeed: 77 };
  const voyage = () => {
    const s = ferry({}, env);
    sail(s, 6, { throttle: 1, bow: -.5, lights: true }, { env, steer: .6 });
    return sail(s, 6, { throttle: -.7, bow: .8, horn: true, ramp: true }, { env, steer: -1 });
  };
  const a = voyage(), b = voyage();
  assert.deepEqual([a.x, a.y, a.theta, a.vx, a.vy, a.omega, a.heel, a.motor], [b.x, b.y, b.theta, b.vx, b.vy, b.omega, b.heel, b.motor]);
});

test('neutral stops the engine and keeps the gate, the lines and the lights', () => {
  const control = { steer: 1, trim: 0, crewPose: 2, motor: { throttle: 1, bow: -1, ramp: true, moor: true, lights: true, searchlight: true, horn: true } };
  const idle = Room.neutral(control);
  assert.equal(idle.steer, 0);
  assert.deepEqual(idle.motor, { throttle: 0, bow: 0, ramp: true, moor: true, lights: true, searchlight: true, horn: false });
  assert.equal(control.motor.throttle, 1, 'the original order is untouched');
  assert.equal('motor' in Room.neutral({ steer: 1 }), false);
});

test('ferries sail and fall silent in a live room, free and on the start line', () => {
  for (const mode of ['free', 'course']) {
    const room = new Room.RoomSimulation(Room.roomWeather({ speed: 8 }));
    assert.ok(room.configure({ mode, courseType: 'gates', courseVariant: 'short' }));
    const order = { throttle: 1, bow: 0, lights: true };
    const players = new Map([0, 1].map(slot => ['p' + slot, { id: 'p' + slot, name: 'P', boat: 'ferry', slot, ws: {}, inputAt: 0, lastSeq: 0,
      control: { steer: 0, trim: 0, crewPose: 2, difficulty: 'hard' } }]));
    room.start(players);
    for (const p of players.values()) p.control = { ...p.control, motor: order };
    const run = (seconds, from, live) => {
      for (let i = 0; i < seconds * 60; i++) {
        const now = from + i * 1000 / 60;
        if (live) for (const p of players.values()) p.inputAt = now;
        room.step(players, now);
        for (const s of room.boats.values()) assert.ok(!s.ground?.contact, mode + ' grounded');
      }
    };
    const spool = sim.profiles.get('ferry').propulsion.spoolSeconds + 1;
    run(spool, 0, true);
    for (const s of room.boats.values()) {
      numbers(s.motor, 'motor');
      assert.ok(s.motor.shaft > .95 && s.motor.lights && ahead(s) > 2, mode + ' ' + ahead(s));
    }
    run(spool + 1, spool * 1000, false);
    for (const s of room.boats.values()) assert.deepEqual([s.motor.throttle, s.motor.shaft, s.motor.lights], [0, 0, true], mode);
    assert.equal(room.packet().boats.p0.motor.order, 0);
  }
});

test('her two diesels sag as the clutch bites, climb slowly, and never quite agree', () => {
  const s = ferry(), full = scope.SailingFerry.REVS.full, seen = [];
  sail(s, 3, { throttle: 0 });
  const revs = i => s.motor.diesels[i].shown;
  assert.ok(Math.abs(revs(0) - 650) < 25 && Math.abs(revs(1) - 650) < 25, 'idling near 650');
  assert.ok(s.motor.diesels[0].load < .15);
  sail(s, 9, { throttle: 1 }, { each: () => seen.push([revs(0), revs(1), Math.abs(s.motor.shaft), s.motor.diesels[0].load]) });
  const low = Math.min(...seen.slice(0, 120).map(v => v[0])), half = seen.findIndex(v => v[0] > 1575) / 60, top = Math.max(...seen.map(v => v[0]));
  assert.ok(low < 640 && low > 540, 'a short dip: ' + low);
  assert.ok(half > 1.8 && half < 6, 'halfway up after ' + half + ' s');
  assert.ok(top < full * 1.01 && top > full * .97, 'the governor holds her: ' + top);
  for (let i = 1; i < seen.length; i++) assert.ok(Math.abs(seen[i][0] - seen[i - 1][0]) < 25, 'no leap');
  const last = seen.at(-1); assert.ok(Math.abs(last[0] - last[1]) > 3 && Math.abs(last[0] - last[1]) < 40);
  // The same revs carry more while she gathers way than when she is running.
  const at = seen.find(v => v[0] > 2000)[3]; sail(s, 30, { throttle: .77 }); assert.ok(at > s.motor.diesels[0].load + .1);
});

test('the live service checks the ferry controls and passes them on', async t => {
  const server = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT: '0', TACK_LIVE_AUTHORITY: 'browser' }, cwd: require('node:path').resolve(__dirname, '..') });
  t.after(() => server.kill());
  const [data] = await once(server.stdout, 'data');
  const ws = new WebSocket('ws://127.0.0.1:' + JSON.parse(data.toString().split('\n')[0]).port);
  t.after(() => ws.terminate());
  const queue = [];
  ws.on('message', m => queue.push(JSON.parse(m)));
  await once(ws, 'open');
  const post = m => ws.send(JSON.stringify({ protocol, world: sim.map.version, ...m }));
  const next = async wanted => {
    for (const end = Date.now() + 6000; Date.now() < end; await new Promise(r => setTimeout(r, 5))) {
      const i = queue.findIndex(wanted);
      if (i >= 0) return queue.splice(i, 1)[0];
    }
    throw Error('No answer from the live service');
  };
  post({ type: 'create', name: 'Skipper', boat: 'ferry' });
  const { session, nextSeq } = await next(m => m.type === 'joined');
  post({ type: 'start', session, settings: { mode: 'free', courseType: 'gates', courseVariant: 'short' } });
  await next(m => m.type === 'authority' && m.action === 'start');
  let seq = nextSeq;
  const answer = extra => {
    post({ type: 'input', session, seq: seq++, steer: 0, trim: 0, crewPose: 2, ...extra });
    return next(m => m.type === 'error' || m.type === 'authority' && m.action === 'input');
  };
  const full = { throttle: -.5, bow: 1, ramp: true, moor: false, lights: true, searchlight: false, horn: true };
  assert.deepEqual((await answer({ motor: { ...full, extra: 1 } })).control.motor, full);
  assert.deepEqual((await answer({ motor: { throttle: 1 } })).control.motor, { throttle: 1 });
  assert.deepEqual((await answer({})).control.motor, {});
  for (const motor of [null, [], 'full', 1, { throttle: 1.1 }, { throttle: '1' }, { throttle: null }, { bow: -2 }, { ramp: 1 }, { moor: 'yes' }, { lights: null }, { searchlight: 0 }, { horn: 1 }])
    assert.equal((await answer({ motor })).type, 'error', JSON.stringify(motor));
  post({ type: 'boat', session, boat: 'laser' });
  // The relay only changes boats between sailings.
  if (await next(m => m.type === 'error' || m.type === 'roster' && m.players[0].boat === 'laser').then(m => m.type === 'roster'))
    assert.equal((await answer({ motor: { throttle: 0 } })).type, 'error', 'a sailing boat has no engine');
  else assert.fail('the boat was not changed');
});

test('the owner\'s ferry pulls harder, turns sharper and whips the water from astern to ahead', () => {
  asTuned();
  try {
    let t95;
    sail(ferry(), 20, { throttle: 1 }, { each: (s, t) => { if (!t95 && ahead(s) >= 8.5) t95 = t; } });
    between(t95, 6, 10.5, 'seconds from rest to the old full speed');
    const s = sail(ferry(), 30, { throttle: -1 });
    let stopped, churn = 0, shudder = 0;
    sail(s, 20, { throttle: 1 }, { each: (b, t) => { churn = Math.max(churn, b.motor.churn); shudder = Math.max(shudder, b.motor.shudder); if (!stopped && ahead(b) >= 0) stopped = t; } });
    between(stopped, 3.5, 7, 'seconds to stop her from full astern');
    assert.ok(ahead(s) > 7, 'she shoots ahead: ' + ahead(s));
    assert.ok(churn > .9, 'churn ' + churn);
    assert.ok(shudder > .9, 'shudder ' + shudder);
    sail(s, 30, { throttle: 1 });
    assert.ok(s.motor.churn < .01, 'still churning under way ' + s.motor.churn);
    assert.ok(s.motor.shudder < .01, 'still shuddering under way ' + s.motor.shudder);
    let biting = 0;
    sail(ferry(), 2.5, { throttle: 1 }, { each: b => { biting = Math.max(biting, b.motor.shudder); } });
    assert.equal(biting, 0, 'no shudder pulling away from rest');
    assert.equal(s.capsized, false);
  } finally { asBuilt(); }
});
