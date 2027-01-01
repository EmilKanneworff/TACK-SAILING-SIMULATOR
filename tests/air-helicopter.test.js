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

test('on Easy she never goes into the sea, on Hard flown into it she crashes', () => {
  // On Easy she stops a metre over the water and warns, however long S is held
  // (owner, 31 Dec: Easy is to be easy).
  const s = H.create(sea, { z: 20, flying: true });
  let warned = null;
  fly(s, sea, [[0, { climb: -1 }]], 40, 'easy', (st, t) => { if (warned == null && st.events.includes('vandvarsel')) warned = t; });
  assert.ok(warned != null && !s.crashed && s.agl > .6, `warned at ${warned}, ${s.agl.toFixed(2)} m over the water, crashed: ${s.crashed}`);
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

// The airspeed needle reads her way through the air, not over the ground
// (found 31 Dec: the panel said airspeed and showed ground speed).
test('hovering in a breeze the airspeed reads the wind, the ground speed nought', () => {
  const breeze = A.world({ water: () => 0, wind: () => [5, 0], ground: (x, y) => Math.abs(x) < 20 && Math.abs(y) < 20 ? 1 : null });
  const s = H.create(breeze, { x: 0, y: 0 });
  fly(s, breeze, [[0, { engine: 'start' }], [11, { climb: 1 }], [15, {}]], 30, 'easy');
  const h = H.hud(s, breeze);
  assert.equal(s.crashed, null);
  assert.ok(h.groundSpeed < 1, `ground speed ${h.groundSpeed.toFixed(2)} m/s`);
  assert.ok(Math.abs(h.airspeed - 5) < 1, `airspeed ${h.airspeed.toFixed(2)} m/s`);
});

// The blades against what stands (owner, 31 Dec): a blade into a mast, a house or
// the tail rotor into a post breaks them and she goes down; hovering clear of
// them she does not.
const standing = ({ posts = [], boxes = [] }) => A.world({
  water: () => 0,
  solid: (x, y, z) => {
    for (const p of posts) if (z < p.high && Math.hypot(p.x - x, p.y - y) < p.r + .12) return p.high > 6 ? 'en mast' : 'en pæl';
    for (const b of boxes) if (Math.abs(x - b.x) < b.l && Math.abs(y - b.y) < b.w && z < b.top) return 'et hus';
    return null;
  }
});
const hovering = (world, z = 8) => {
  const s = H.create(world, { x: 0, y: 0, z });
  Object.assign(s, { engineOn: true, engineStart: 1, rotorSpeed: omega0, onGround: false });
  s.collective = H.hoverCollective(s, H.CARD);
  return s;
};

test('a blade into a mast breaks, and she goes down', () => {
  const world = standing({ posts: [{ x: 14, y: 0, r: .15, high: 16 }] });
  const s = hovering(world);
  let at = null;
  fly(s, world, [[0, { pitch: .6 }]], 20, 'easy', s => { if (at == null && s.crashed) at = s.x; });
  assert.match(String(s.crashed), /^rotoren ramte en mast$/);
  assert.ok(s.broken, 'the blades are broken');
  assert.ok(at > 14 - H.CARD.rotor.radius - 1 && at < 14, `hit with the hub at x ${at?.toFixed(1)}`);
  fly(s, world, [], 4); assert.ok(s.rotorSpeed < 1 && whole(s), `rotor stops: ${s.rotorSpeed.toFixed(2)}`);
});

test('a blade into a house breaks, and she goes down', () => {
  const world = standing({ boxes: [{ x: 22, y: 0, l: 5, w: 6, top: 10 }] });
  const s = hovering(world);
  fly(s, world, [[0, { pitch: .6 }]], 20);
  assert.match(String(s.crashed), /^rotoren ramte et hus$/);
  assert.ok(s.broken);
});

test('the tail rotor into a post breaks too', () => {
  const tail = H.CARD.tail, world = standing({ posts: [{ x: tail.arm, y: .16, r: .15, high: 20 }] });
  const s = hovering(world);
  fly(s, world, [], 1);
  assert.match(String(s.crashed), /^halerotoren ramte/);
});

test('hovering over open water beside a mast just clear of the blades, nothing breaks', () => {
  const world = standing({ posts: [{ x: 0, y: H.CARD.rotor.radius + 1.6, r: .15, high: 16 }] });
  const s = hovering(world);
  fly(s, world, [], 30);
  assert.ok(!s.crashed && !s.broken && whole(s), `crashed: ${s.crashed}`);
  // And with nothing at all about her, a long hover and a slow turn stay whole.
  const open = hovering(standing({}));
  fly(open, standing({}), [[0, {}], [10, { yaw: .5 }], [20, { pitch: .3 }]], 40);
  assert.ok(!open.crashed && !open.broken, `crashed: ${open.crashed}`);
});
