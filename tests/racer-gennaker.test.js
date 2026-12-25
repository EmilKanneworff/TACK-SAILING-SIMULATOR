'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const { WebSocket } = require('ws');
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), P = sim.physics, D = P.DEG;
const course = (side, twa) => (90 - side * twa) * D;

// Sails a course over the open sea and returns the boat and its last seconds.
function sail({ wind, twa, side = 1, seconds = 40, difficulty = 'hard', controls = () => ({}), sheet = .2, y = -13000 }) {
  const env = { ...P.DEFAULT_ENV, boatId: 'dinghy', difficulty, speed: wind, direction: 0, gusts: 0,
    waveHeight: .012 * wind * wind, chop: .1, shelter: false, ironsHelp: false, autoRecovery: false };
  delete env.waves;
  const angle = t => course(side, typeof twa === 'function' ? twa(t) : twa), start = angle(0);
  const boat = P.createState({ x: 0, y, theta: start, sheet, crewPose: 2,
    vx: 4 * Math.cos(start), vy: 4 * Math.sin(start) }, env);
  let knots = 0, heel = 0, peakHeel = 0, samples = 0;
  const log = [];
  for (let i = 0; i < seconds * 60; i++) {
    const t = i / 60, target = angle(t), lee = Math.sign(boat.boom || 1), pressed = boat.heel * lee / D;
    const steer = P.clamp(2.1 * P.wrap(boat.theta - target) + 1.3 * boat.omega, -1, 1);
    P.step(boat, { steer, steerDigital: false, crew: -lee, crewPose: pressed > 8 ? 3 : pressed > 3 ? 2 : 1,
      sheetTarget: sheet, ...controls(t) }, env, 1 / 60);
    peakHeel = Math.max(peakHeel, pressed);
    if (t > seconds - 15) { knots += P.instruments(boat, null, env).waterKnots; heel += pressed; samples++; }
    if (i % 30 === 0) log.push({ t, heel: pressed, twa: Math.abs(boat.wind.twa) / D, ...structuredClone(boat.spinnaker ?? {}) });
  }
  return { boat, env, log, peakHeel, knots: knots / samples, heel: heel / samples };
}
const kite = { spinnaker: true, downwindType: 'gennaker' };

test('the racer sails faster downwind with her gennaker on both tacks', () => {
  // In waves the gain is a matter of which boat catches a wave: from one
  // starting place to the next it runs from .9 to 1.4 knots in 4 m/s of wind and
  // from -.8 to 4.6 in 7 m/s. The mean of six is steadier: 1.2 and 1.0 on the two
  // tacks in 4 m/s, 2.3 and 2.5 in 7 m/s.
  const places = [-13000, -12500, -12000, -11500, -11000, -10000];
  for (const [wind, twa, least, most] of [[4, 140, 1, 3], [7, 145, 1.5, 4]]) for (const side of [-1, 1]) {
    const gains = [];
    for (const y of places) {
      const plain = sail({ wind, twa, side, y }), pulled = sail({ wind, twa, side, y, controls: () => kite });
      const label = JSON.stringify({ wind, twa, side, y, plain: plain.knots, pulled: pulled.knots });
      gains.push(pulled.knots - plain.knots);
      assert.equal(plain.boat.spinnaker, undefined, 'no extra state before the first hoist');
      assert.equal(pulled.boat.spinnaker.hoist, 1, label);
      // In light air the cloth breathes a little, so judge the mean and not one instant.
      const filling = pulled.log.filter(sample => sample.t > 25);
      assert.ok(filling.reduce((sum, sample) => sum + sample.fill, 0) / filling.length > .7, label);
      // Setting one sail never takes another down.
      assert.equal(pulled.boat.sail.jib.area, sim.profiles.get('dinghy').jibArea, label);
      assert.equal(Math.sign(pulled.boat.spinnaker.side), Math.sign(pulled.boat.boom), label);
      assert.ok(!pulled.boat.capsized && pulled.heel < 15, label);
    }
    const gain = gains.reduce((sum, value) => sum + value, 0) / gains.length;
    assert.ok(gain > least && gain < most, JSON.stringify({ wind, twa, side, gain, gains }));
  }
});

test('carried too high the gennaker broaches the racer, and easing or dousing brings her back', () => {
  const twa = t => t < 12 ? 145 : t < 26 ? 105 : 150;
  const eased = sail({ wind: 10, twa, seconds: 48, controls: t => ({ ...kite, ...(t > 25 && t < 34 ? { rig: { extraSheet: 0 } } : {}) }) });
  const doused = sail({ wind: 10, twa, seconds: 48, controls: t => t < 25 ? kite : { spinnaker: false, downwindType: 'gennaker' } });
  for (const run of [eased, doused]) {
    const broached = run.log.filter(x => x.t > 16 && x.t < 25), after = run.log.filter(x => x.t > 40);
    assert.ok(Math.max(...broached.map(x => x.heel)) > 30);
    assert.ok(Math.min(...broached.map(x => x.twa)) < 100);
    assert.ok(after.every(x => x.twa > 125 && x.heel < 20), JSON.stringify(after.map(x => [x.twa, x.heel])));
    assert.equal(run.boat.capsized, false);
  }
  assert.equal(doused.boat.spinnaker.hoist, 0);
  assert.equal(doused.boat.sail.spinnaker, null);
  assert.ok(doused.boat.sail.jib.area > 19.9);
});

test('easy crew waits in strong wind and douses a gennaker that lays the boat over', () => {
  const strong = sail({ wind: 17, twa: 150, seconds: 8, difficulty: 'easy', controls: () => kite });
  assert.equal(strong.boat.spinnaker.hoist, 0);
  assert.equal(strong.boat.spinnaker.waitingFor, 'strong');
  const pressed = sail({ wind: 10, twa: t => t < 12 ? 145 : 105, seconds: 40, difficulty: 'easy', controls: () => kite });
  assert.ok(pressed.log.some(x => x.phase === 'up' && x.heel > 30));
  assert.ok(pressed.log.some(x => x.t > 14 && x.phase === 'lowering'));
  assert.equal(pressed.boat.capsized, false);
});

test('the racer gybes her gennaker, trims it by hand and hands the sheet back at the next hoist', () => {
  const gybe = sail({ wind: 7, twa: t => t < 14 ? 145 : 215, seconds: 34, controls: () => kite });
  assert.ok(gybe.log.find(x => x.t === 13).side * gybe.boat.spinnaker.side < 0);
  assert.ok(gybe.boat.spinnaker.fill > .8 && !gybe.boat.capsized);
  const trimmed = sail({ wind: 7, twa: 145, seconds: 30, controls: t => t < 10 ? kite : t < 16 ? { ...kite, rig: { extraSheet: 0 } }
    : t < 21 ? { spinnaker: false, downwindType: 'gennaker' } : kite });
  assert.ok(trimmed.log.find(x => x.t === 15.5).luff > .8);
  assert.equal(trimmed.log.find(x => x.t === 20.5).phase, 'down');
  assert.ok(trimmed.boat.spinnaker.fill > .8);
  assert.equal(trimmed.boat.cruiserRig.extraSheet, null);
});

test('the racer ignores sails she does not carry', () => {
  for (const downwindType of ['code0', 'spinnaker']) {
    const { boat } = sail({ wind: 7, twa: 145, seconds: 3, controls: () => ({ spinnaker: true, downwindType }) });
    assert.equal(boat.spinnaker.hoist, 0);
    assert.equal(boat.sail.jib.area, sim.profiles.get('dinghy').jibArea);
  }
});

test('the live service accepts a gennaker sheet from a racer, not from a dinghy, and no cruiser headsail', async t => {
  const protocol = require('../assets/live-protocol'), world = sim.map.version;
  const server = spawn(process.execPath, [path.resolve(__dirname, '../server/index.js')],
    { env: { ...process.env, PORT: '0', TACK_LIVE_AUTHORITY: 'browser' } });
  t.after(() => server.kill());
  const [data] = await once(server.stdout, 'data'), { port } = JSON.parse(data.toString().split('\n')[0]);
  const open = async () => {
    const ws = new WebSocket('ws://127.0.0.1:' + port), queue = [];
    ws.on('message', raw => queue.push(JSON.parse(raw)));
    t.after(() => ws.terminate());
    await once(ws, 'open');
    return { post: message => ws.send(JSON.stringify({ protocol, world, ...message })),
      next: async match => {
        for (const end = Date.now() + 6000; Date.now() < end;) {
          const found = queue.findIndex(match);
          if (found >= 0) return queue.splice(found, 1)[0];
          await new Promise(resolve => setTimeout(resolve, 10));
        }
        throw Error('Timed out');
      } };
  };
  const host = await open();
  host.post({ type: 'create', name: 'Vært', boat: 'laser' });
  const room = await host.next(m => m.type === 'joined'), guests = {};
  for (const boat of ['dinghy', 'laser']) {
    const guest = guests[boat] = await open();
    guest.post({ type: 'join', code: room.code, name: boat, boat });
    guest.seat = await guest.next(m => m.type === 'joined');
  }
  host.post({ type: 'start', session: room.session, settings: { mode: 'free', courseType: 'gates', courseVariant: 'short' } });
  await host.next(m => m.type === 'authority' && m.action === 'start');
  const send = (boat, step, rig) => guests[boat].post({ type: 'input', session: room.session, seq: guests[boat].seat.nextSeq + step,
    steer: 0, trim: 0, crewPose: 2, spinnaker: true, downwindType: 'gennaker', rig });
  send('dinghy', 0, { reef: 0, extraSheet: .4 });
  const { control } = await host.next(m => m.type === 'authority' && m.action === 'input' && m.id === guests.dinghy.seat.id);
  assert.deepEqual([control.spinnaker, control.downwindType, control.rig.extraSheet], [true, 'gennaker', .4]);
  for (const [boat, step, rig] of [['dinghy', 1, { headsail: 1 }], ['dinghy', 2, { extraSheet: 1.2 }], ['laser', 0, { extraSheet: .4 }]]) {
    send(boat, step, rig);
    assert.match((await guests[boat].next(m => m.type === 'error')).message, /input/, boat + JSON.stringify(rig));
  }
});
