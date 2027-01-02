'use strict';
// The sailor's hand on the boom: held by the player, on every boat with a boom.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const HeldHelm = require('../assets/held-helm.js');

const sim = createSimulation(), P = sim.physics, D = P.DEG, dt = 1 / 60;
// A soft mainsail on a boom: not the foilers, the square sail or a sail board.
const boomed = sim.profiles.ALL.filter(c => (c.kind === 'dinghy' || c.kind === 'keelboat') && !c.squareSail);

function inIrons(boatId, wind) {
  const env = { ...P.DEFAULT_ENV, boatId, difficulty: 'hard', speed: wind, direction: 0, gusts: 0, waveHeight: 0, chop: 0, waves: 0, shelter: false, autoRecovery: false };
  const s = sim.createBoat(boatId, { x: 0, y: -13000, theta: 90 * D, vx: 0, vy: 0, sheet: .3 }, env);
  return { env, s, orders: { trim: 0, sheetTarget: .3, crewPose: 2, difficulty: 'hard', steer: 0, steerDigital: false } };
}

test('every boat with a boom says how hard her people can push it', () => {
  assert.ok(boomed.length >= 9);
  for (const c of boomed) assert.ok(c.boomPush > 0, c.id);
});

for (const c of boomed) {
  test(`${c.id}: the boom goes out to the side pushed, and stays put with no key held`, () => {
    for (const side of [-1, 0, 1]) {
      const { env, s, orders } = inIrons(c.id, 3);
      for (let i = 0; i < 4 / dt; i++) {
        sim.stepBoat(s, { ...orders, boomPush: side }, env, dt);
        s.x = 0; s.y = -13000; s.vx = 0; s.vy = 0; s.theta = 90 * D; s.omega = 0;
      }
      if (side) assert.ok(s.boom * side > 8 * D, `${side}: ${(s.boom / D).toFixed(1)}`);
      else assert.ok(Math.abs(s.boom) < 8 * D, `${(s.boom / D).toFixed(1)}`);
    }
  });
}

// US Sailing: "back the mainsail by pushing the boom on the side you want to
// turn toward", with the tiller held that same way. A ship's wheel works the
// other way round going astern. side: 1 starboard, -1 port.
for (const [boatId, side] of [['laser', 1], ['laser', -1], ['folkboat', 1], ['folkboat', -1], ['yacht', 1], ['yacht', -1]]) {
  test(`${boatId}: pushed to ${side > 0 ? 'starboard' : 'port'}, she backs out with her bow that way, sooner than by the helm alone`, () => {
    const seconds = push => {
      const { env, s, orders } = inIrons(boatId, 6), helm = new HeldHelm(P), wheel = sim.profiles.get(boatId).wheel;
      for (let i = 1; i < 60 / dt; i++) {
        helm.step(wheel ? -side : side, s, env, dt);
        sim.stepBoat(s, { ...orders, steer: helm.steer(s, env), boomPush: push }, env, dt);
        const turned = -P.wrap(s.theta - 90 * D) * side;
        if (Math.abs(turned) > 45 * D) { assert.ok(turned > 0, 'the wrong way'); return i * dt; }
      }
      return Infinity;
    };
    const alone = seconds(0), backed = seconds(side);
    assert.ok(backed < .75 * alone && backed < 30, `${alone} ${backed}`);
  });
}

test('a jib is not made fast to the boom: it stays along the wind while the boom is pushed out', () => {
  for (const boatId of ['folkboat', 'yacht']) {
    const { env, s, orders } = inIrons(boatId, 6);
    for (let i = 0; i < 4 / dt; i++) {
      sim.stepBoat(s, { ...orders, boomPush: 1 }, env, dt);
      s.x = 0; s.y = -13000; s.vx = 0; s.vy = 0; s.theta = 90 * D; s.omega = 0;
    }
    assert.ok(s.boom > 5 * D && Math.abs(s.sail.jib.angle) < 5 * D, `${boatId} ${(s.sail.jib.angle / D).toFixed(1)}`);
  }
});

// Owner, 2 Jan: while 4 or 6 is held the sailor holds the dinghy flat himself;
// let go, and it is as before. Every dinghy with a boom, from the shared data.
for (const c of boomed.filter(c => c.kind === 'dinghy')) {
  test(`${c.id}: held flat while the boom is pushed, and her sailor's own side is kept`, () => {
    for (const side of [1, -1]) {
      const { env, s, orders } = inIrons(c.id, 6), own = s.crewSide;
      for (let i = 0; i < 15 / dt; i++) {
        sim.stepBoat(s, { ...orders, boomPush: side }, env, dt);
        assert.ok(!s.capsized, `${side}: over after ${(i * dt).toFixed(1)} s`);
      }
      assert.equal(s.crewSide, own);
      for (let i = 0; i < 5 / dt; i++) sim.stepBoat(s, orders, env, dt);
      assert.ok(Math.abs(s.crewSideBlend - own) < .05, `${s.crewSideBlend} ${own}`);
    }
  });
}
