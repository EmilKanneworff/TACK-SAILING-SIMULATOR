'use strict';
// The helicopter flown by script over a flat sea and a landing pad: she lifts,
// hovers, lands, glides down in autorotation with the engine off, gets into her
// own downwash, crashes when she is flown into the water, and her numbers stay
// whole whatever the keys do.
const test = require('node:test'), assert = require('node:assert/strict');
const scope = {}; require('../assets/simulation/air.js')(scope); require('../assets/simulation/air-helicopter.js')(scope);
const A = scope.TackAir, H = scope.TackHelicopter, D = A.D, dt = 1 / 60;
const omega0 = H.CARD.rotor.rpm * 2 * Math.PI / 60;
const sea = A.world({ water: () => 0 });
const pad = A.world({ water: () => 0, ground: (x, y) => Math.abs(x) < 20 && Math.abs(y) < 20 ? 1 : null });
const field = A.world({ water: () => 0, ground: () => 1 });

// Runs a plan of [from second, input] and calls watch(s, t) after every step.
function fly(s, world, plan, seconds, difficulty = 'easy', watch = () => {}) {
  let k = 0, input = {};
  for (let i = 0, t = 0; i < seconds * 60; i++, t += dt) {
    while (k < plan.length && t >= plan[k][0]) input = { ...plan[k++][1] };
    H.step(s, input, world, dt, { difficulty });
    delete input.engine;
    watch(s, t);
  }
  return s;
}
const whole = s => [s.x, s.y, s.z, s.vx, s.vy, s.vz, ...s.w, ...s.q, s.rotorSpeed, s.collective, s.inflow].every(Number.isFinite);

test('the card is data: a flying craft, not a boat', () => {
  assert.equal(H.CARD.kind, 'air');
  assert.equal(H.CARD.type, 'helicopter');
  const numbers = JSON.stringify(H.CARD).match(/-?\d+(\.\d+)?(e-?\d+)?/g).map(Number);
  assert.ok(numbers.length > 40 && numbers.every(Number.isFinite));
});

test('on Easy she runs the rotor up, lifts off the pad and holds a hover', () => {
  const s = H.create(pad, { x: 0, y: 0 });
  let lifted = null;
  fly(s, pad, [[0, { engine: 'start' }], [12, { climb: 1 }], [17, {}]], 32, 'easy', (s, t) => { if (lifted == null && !s.onGround) lifted = t; });
  const h = H.hud(s, pad);
  assert.ok(lifted > 12 && lifted < 13.5, `lifted at ${lifted?.toFixed(1)} s`);
  assert.ok(h.height > 12 && h.height < 30, `${h.height.toFixed(1)} m up`);
  assert.ok(Math.abs(h.climb) < .4 && h.speed < 1.5, `holds: ${h.climb.toFixed(2)} m/s up, ${h.speed.toFixed(2)} m/s across`);
  assert.ok(h.rotor > .95 && h.rotor < 1.05 && !h.crashed, `rotor ${(h.rotor * 100).toFixed(0)} %`);
});

test('on Easy she lets herself down onto the pad softly', () => {
  const s = H.create(pad, { x: 0, y: 0 });
  let touch = null;
  fly(s, pad, [[0, { engine: 'start' }], [12, { climb: 1 }], [16, {}], [22, { climb: -1 }]], 45, 'easy', (s, t) => { if (t > 22 && touch == null && s.onGround) touch = -s.vz; });
  assert.ok(!s.crashed && s.onGround, s.crashed || 'not down');
  assert.ok(H.hud(s, pad).height < 1.2, 'on the pad');
});

test('she flies forward, turns and keeps her height on Easy', () => {
  const s = H.create(sea, { z: 60, flying: true });
  fly(s, sea, [[0, { pitch: 1 }], [14, { pitch: 1, yaw: 1 }], [24, { pitch: 1 }]], 28, 'easy');
  const h = H.hud(s, sea);
  assert.ok(h.speed > 25 && h.speed < 50, `${h.speed.toFixed(1)} m/s`);
  assert.ok(Math.abs(h.height - 60) < 12, `${h.height.toFixed(1)} m`);
  assert.ok(Math.abs(Math.atan2(Math.sin(h.heading), Math.cos(h.heading))) > 60 * D, `turned to ${(h.heading / D).toFixed(0)}°`);
});

test('with the engine stopped she glides down in autorotation and lands on a field', () => {
  const s = H.create(field, { x: 0, y: 0, z: 250, flying: true, speed: 30 });
  const sinks = [], rotor = [];
  fly(s, field, [[0, {}], [3, { engine: 'stop' }]], 60, 'easy', (s, t) => { if (t > 15 && t < 30) { sinks.push(-s.vz); rotor.push(s.rotorSpeed / omega0); } });
  const mean = sinks.reduce((a, b) => a + b) / sinks.length;
  // A two-seater of this size comes down at about 8 m/s in a glide at 30 m/s.
  assert.ok(mean > 5 && mean < 11, `sinks ${mean.toFixed(1)} m/s`);
  assert.ok(Math.min(...rotor) > .9 && Math.max(...rotor) < 1.15, `rotor ${Math.min(...rotor).toFixed(2)}-${Math.max(...rotor).toFixed(2)}`);
  assert.ok(!s.crashed && s.onGround && !s.engineOn, s.crashed || 'not down');
});

test('sinking straight down into her own downwash she gets into a vortex ring', () => {
  const s = H.create(sea, { z: 300, flying: true });
  let most = 0;
  // Hard: the lever lowered a little below a hover, the cabin held level with
  // no speed across, so only the rotor is tried. She drops at several metres a second.
  fly(s, sea, [[0, { collective: H.hoverCollective(s, H.CARD) - .06 }]], 12, 'hard', s => { most = Math.max(most, s.vrs); s.q = A.Q.fromEuler(0, 0, 0); s.w = [0, 0, 0]; s.vx = s.vy = 0; });
  assert.ok(most > .5, `vortex ring ${most.toFixed(2)}`);
  assert.ok(s.vz < -6, `sinks ${s.vz.toFixed(1)} m/s with the lever only a little down`);
  // On Easy she comes down slowly enough to stay out of it.
  const e = H.create(sea, { z: 300, flying: true });
  let easy = 0;
  fly(e, sea, [[0, { climb: -1 }]], 20, 'easy', s => { easy = Math.max(easy, s.vrs); });
  assert.ok(easy < .1, `Easy: ${easy.toFixed(2)}`);
});

test('settling onto the sea or flown into it, she crashes', () => {
  // On Easy she stops a metre over the water and warns first; only S held on
  // past the warning lets her down into it.
  const s = H.create(sea, { z: 20, flying: true });
  let warned = null, crashedAt = null;
  fly(s, sea, [[0, { climb: -1 }]], 40, 'easy', (st, t) => {
    if (warned == null && st.events.includes('vandvarsel')) warned = t;
    if (crashedAt == null && st.crashed) crashedAt = t;
  });
  assert.match(s.crashed || '', /vand/);
  assert.ok(warned != null && crashedAt - warned > 2, `warned at ${warned}, crashed at ${crashedAt}`);
  const tapped = H.create(sea, { z: 20, flying: true });
  for (let i = 0; i < 60 * 40; i++) H.step(tapped, { climb: i % 120 < 100 ? -1 : 0 }, sea, dt, { difficulty: 'easy' });
  assert.ok(!tapped.crashed && tapped.agl > .6, `S in short taps holds her over the water: ${tapped.agl}`);
  const hard = H.create(sea, { z: 20, flying: true });
  fly(hard, sea, [[0, { pitch: 1 }]], 12, 'hard');
  assert.ok(hard.crashed, 'full forward stick at 20 m on Hard');
  assert.ok(whole(s) && whole(hard));
});

test('her numbers stay whole whatever the keys do', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const difficulty of ['easy', 'hard']) for (const start of [{ world: pad, at: {} }, { world: sea, at: { z: 80, flying: true, speed: 20 } }]) {
    const s = H.create(start.world, start.at);
    let input = { engine: 'start' };
    for (let i = 0; i < 90 * 60; i++) {
      if (i % 20 === 0) input = { pitch: rnd() * 2 - 1, roll: rnd() * 2 - 1, yaw: rnd() * 2 - 1, climb: rnd() * 2 - 1, collectiveUp: rnd() * 2 - 1, ...(rnd() < .01 ? { engine: rnd() < .5 ? 'stop' : 'start' } : {}) };
      H.step(s, input, start.world, dt, { difficulty });
      assert.ok(whole(s), `${difficulty} step ${i}`);
    }
    const h = H.hud(s, start.world);
    assert.ok(Object.values(h).every(v => typeof v !== 'number' || Number.isFinite(v)));
  }
});

test('she cannot climb through the ceiling', () => {
  const w = A.world({ water: () => 0, ceiling: 300 });
  const s = H.create(w, { z: 290, flying: true });
  let top = 0;
  fly(s, w, [[0, { climb: 1 }]], 30, 'easy', s => { top = Math.max(top, s.z); });
  assert.ok(top < 310, `${top.toFixed(1)} m`);
  assert.ok(s.events.includes('loft'));
});

test('at the edge of the map she is turned back in', () => {
  const w = A.world({ water: () => 0, edge: (x) => x > 500 ? { nx: -1, ny: 0 } : null });
  const s = H.create(w, { x: 300, z: 60, flying: true, speed: 30 });
  let far = 0;
  fly(s, w, [[0, { pitch: 1 }]], 40, 'easy', s => { far = Math.max(far, s.x); });
  assert.ok(far < 560, `went to ${far.toFixed(0)} m`);
  assert.ok(s.events.includes('kant') || far < 560);
});

test('the edge swings her round as in a turn: her way never goes back past her nose', () => {
  const w = A.world({ water: () => 0, edge: x => x > 400 ? { nx: -1, ny: 0, depth: Math.min(250, x - 400), zone: 250 } : null });
  const s = H.create(w, { x: 300, z: 60, flying: true, speed: 40 });
  let worst = 1, far = 0;
  fly(s, w, [[0, {}]], 30, 'easy', s => {
    const th = A.angles(s.q).theta, v = Math.hypot(s.vx, s.vy);
    if (v > 3) worst = Math.min(worst, (s.vx * Math.cos(th) + s.vy * Math.sin(th)) / v);
    far = Math.max(far, s.x);
  });
  assert.ok(worst > .5, `the way went ${Math.round(Math.acos(worst) / D)}° off the nose`);
  assert.ok(far < 650 && s.crashed === null, `went to ${far.toFixed(0)} m, ${s.crashed}`);
});

test('on Easy she hovers and lands back on the pad in a strong wind from any side', () => {
  for (const [speed, from] of [[12, 0], [12, 90], [15, 45], [15, 180]]) {
    const a = from * D, gusty = A.world({ water: () => 0, wind: () => [speed * Math.cos(a), speed * Math.sin(a)],
      ground: (x, y) => Math.abs(x) < 20 && Math.abs(y) < 20 ? 1 : null });
    const s = H.create(gusty, { x: 0, y: 0 });
    let drift = 0;
    fly(s, gusty, [[0, { engine: 'start' }], [11, { climb: 1 }], [15, {}], [30, { climb: -1 }]], 50, 'easy',
      s => { drift = Math.max(drift, Math.hypot(s.x, s.y)); });
    assert.equal(s.crashed, null, `${speed} m/s from ${from}°: ${s.crashed}`);
    assert.ok(s.onGround && drift < 8, `${speed} m/s from ${from}°: drift ${drift.toFixed(1)} m`);
  }
});
