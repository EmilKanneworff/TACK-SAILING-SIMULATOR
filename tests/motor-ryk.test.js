'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();
require('../assets/engine-shake');

// The jolt is measured against the same run with it switched off.
const dt = sim.fixedDt, D = Math.PI / 180;
const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
function run(id, throttle, jolting) {
  const K = sim.powerboat.KICKS, kept = { ...K };
  if (!jolting) for (const k in K) K[k] = { dv: 0, dw: 0 };
  try {
    const s = sim.createBoat(id, { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, calm), out = [];
    const go = (seconds, lever) => {
      for (let i = 0; i < Math.round(seconds / dt); i++) {
        sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, helmHold: true, difficulty: 'easy', motor: { throttle: lever } }, calm, dt);
        out.push({ pitch: s.pitch, way: s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta), kick: s.motor.kick && { ...s.motor.kick } });
      }
    };
    go(10, 0); const from = out.length; go(3, throttle);
    return { out, from, s };
  } finally { Object.assign(K, kept); }
}

for (const id of ['rib', 'gummi', 'mahogni', 'ferry']) for (const [name, way] of [['ahead', 1], ['astern', -1]]) {
  test(`${id}: going ${name} into gear gives a short jolt that way, and it settles`, () => {
    const a = run(id, .06 * way, true), b = run(id, .06 * way, false), bite = a.out.findIndex(o => o.kick);
    assert.ok(bite >= a.from, 'no jolt before the lever is moved');
    assert.equal(Math.sign(a.out[bite].kick.way), way);
    const diff = (key, i) => a.out[i][key] - b.out[i][key], soon = [...Array(Math.round(.5 / dt))].map((_, i) => bite + i);
    const peak = key => soon.reduce((p, i) => Math.abs(diff(key, i)) > Math.abs(p) ? diff(key, i) : p, 0);
    const surge = peak('way') * way, pitch = peak('pitch') * way / D;
    assert.ok(surge > .01 && surge < .3, `surge ${surge} m/s`);
    assert.ok(pitch > .05 && pitch < 2, `pitch ${pitch} degrees`);
    assert.ok(Math.abs(diff('pitch', bite + Math.round(2.5 / dt))) < .1 * D, 'settled');
    assert.equal(a.s.motor.kick, undefined, 'the jolt is over');
  });
}

test('letting go of the gear nods the other way, and less', () => {
  const s = sim.createBoat('gummi', { x: 0, y: -13000 }, calm);
  const go = (n, throttle) => { const seen = []; for (let i = 0; i < n; i++) { sim.stepBoat(s, { motor: { throttle } }, calm, dt); if (s.motor.kick?.age === 0) seen.push(s.motor.kick.way); } return seen; };
  const [bite] = go(Math.round(2 / dt), .06), [letGo] = go(Math.round(2 / dt), 0);
  assert.ok(bite > 0 && letGo < 0 && -letGo < bite);
});

const freeze = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
const vector = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); }, clone() { return { ...this }; } });

test('shaking and rocking are drawn only: the state, and so what is sent to others, is untouched', () => {
  const state = sim.createBoat('rib', { x: 3, y: -13000, theta: .4 }, calm);
  for (let i = 0; i < 60; i++) sim.stepBoat(state, { motor: { throttle: .06 } }, calm, dt);
  state.motor.kick = { age: .05, way: 1 };
  const before = JSON.stringify(state);
  freeze(state);
  const engine = { tilt: { rotation: vector() }, steer: { rotation: vector(), position: vector() } };
  globalThis.TackShake.outboard('rib', state, engine, 0, 0, 650);
  assert.ok(engine.tilt.rotation.z > 2 * D, 'the engine rocks on its mount');
  assert.ok(Math.hypot(engine.steer.position.x, engine.steer.position.y, engine.steer.position.z) > 0, 'and trembles');
  for (const id of Object.keys(globalThis.TackShake.LOOK)) globalThis.TackShake.hull(id, { hull: { position: vector(), rotation: vector() } }, state, 800);
  assert.equal(JSON.stringify(state), before);
});

test('a stopped engine is still, and it trembles less under way than at idle', () => {
  const { buzz, LOOK } = globalThis.TackShake;
  for (const look of Object.values(LOOK)) {
    const most = rpm => Math.max(...[...Array(400)].map((_, i) => Math.abs(buzz(look, i / 97, rpm).y)));
    assert.equal(most(0), 0);
    assert.ok(most(look.fast) < .5 * most(look.idle));
    assert.ok(most(look.idle) <= .008, 'no more than a few millimetres');
  }
});

test('the jolt starts in the very step the gear changes, which is what the clunk is heard on', () => {
  for (const [id, gear] of [['rib', m => m.engines[0].gear], ['mahogni', m => m.engines[0].gear], ['ferry', m => Math.sign(m.throttle)]]) {
    const s = sim.createBoat(id, { x: 0, y: -13000 }, calm), changes = [], jolts = [];
    let was = 0;
    for (const [i, throttle] of [0, .06, 0, -.06, .06].flatMap(t => Array(Math.round(2 / dt)).fill(t)).entries()) {
      sim.stepBoat(s, { motor: { throttle } }, calm, dt);
      const now = gear(s.motor) || 0;
      if (now !== was) { changes.push(i); was = now; }
      if (s.motor.kick?.age === 0) jolts.push(i);
    }
    assert.ok(changes.length >= 4, id);
    assert.deepEqual(jolts, changes, id);
  }
});

for (const id of ['yacht', 'dinghy']) for (const [name, way] of [['ahead', 1], ['astern', -1]]) {
  test(`${id}: under engine, ${name}, the screw taking hold jolts her once`, () => {
    const s = sim.createBoat(id, { x: 0, y: -13000 }, calm), jolts = [];
    for (let i = 0; i < Math.round(12 / dt); i++) {
      sim.stepBoat(s, { gear: { engine: i * dt < 6 ? 0 : .1 * way } }, calm, dt);
      const k = s.gear.engine?.kick;
      if (k?.age === 0) jolts.push({ way: Math.sign(k.way), shaft: Math.abs(s.gear.engine.shaft) });
    }
    assert.equal(jolts.length, 1);
    assert.equal(jolts[0].way, way);
    assert.ok(jolts[0].shaft >= .1 && jolts[0].shaft < .15, 'where the clunk is heard');
    assert.equal(s.gear.engine.kick, undefined, 'the jolt is over');
  });
}

test('every boat with a gearbox nods along her length, under a degree, and the lever jumps a notch', () => {
  const { nod, notch, NOD } = globalThis.TackShake;
  // These three have no NOD in engine-shake.js yet. A new boat with a gearbox must have one.
  const MISSING = ['racerkat', 'sportsfisker', 'wakeboard'];
  for (const id of require('./boats.cjs').gearboxes.filter(id => !MISSING.includes(id))) {
    let most = 0;
    for (let age = 0; age < 1.2; age += .01) {
      const scene = { cameraMode: 0, hull: { rotation: vector() } };
      nod(scene, { boatId: id, motor: { kick: { age, way: 1.8 } } });
      most = Math.max(most, Math.abs(scene.hull.rotation.z));
      assert.equal(scene.hull.rotation.x, 0);
    }
    assert.ok(NOD[id] && most > .1 * D && most < 1.1 * D, `${id} ${most / D}`);
  }
  assert.ok(notch(.06, 1) - notch(.06, 0) > .15 && notch(-.06, -1) < -.2 && notch(1, 1) === 1);
});
