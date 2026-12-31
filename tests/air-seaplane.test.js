'use strict';
// The seaplane on her floats and in the air: taxi, the hump and the step,
// take-off, climb, top speed, the stall, landings soft and hard, weathervaning,
// porpoising, and no broken numbers in rough water.
const test = require('node:test'), assert = require('node:assert/strict');
const scope = {}; require('../assets/simulation/air.js')(scope); require('../assets/simulation/air-seaplane.js')(scope);
const A = scope.TackAir, P = scope.TackSeaplane, D = A.D, dt = 1 / 60;

const calm = (o = {}) => A.world(o);
function run(s, w, seconds, input, env = {}) {
  for (let i = 0; i < seconds * 60; i++) {
    const h = P.hud(s, w);
    P.step(s, typeof input === 'function' ? input(h, s, i / 60) : input, w, dt, env);
    if (s.crashed) break;
  }
  return P.hud(s, w);
}
function started(w, o = {}) {
  const s = P.create(w, o);
  run(s, w, 3, (h, _, t) => ({ engine: t === 0 ? 'start' : null, throttle: 0 }));
  return s;
}
// In the air at a height and speed, level, as if she had taken off.
function flying(w, z, v, o = {}) {
  const s = P.create(w, { z, ...o });
  s.vx = v * Math.cos(o.theta || 0); s.vy = v * Math.sin(o.theta || 0);
  s.engineOn = true; s.engineStart = 1; s.rpm = 2400; s.flown = true; s.onWater = false; s.easyHold = 0;
  return s;
}
// A pilot who holds a climb rate with the stick.
const holdClimb = (want, throttle, k = .25) => h => ({ throttle, pitch: clamp(-(want - h.climb) * k, -1, 1) });
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

test('she floats level on her floats and stays put', () => {
  const w = calm(), s = P.create(w, {});
  run(s, w, 6, {});
  const a = A.angles(s.q), draft = -(s.z + P.CARD.floats.keel);
  assert.ok(draft > .12 && draft < .4, `draft ${draft.toFixed(2)} m`);
  assert.ok(Math.abs(a.roll) < 1 * D && Math.abs(a.pitch) < 6 * D, `pitch ${(a.pitch / D).toFixed(1)} roll ${(a.roll / D).toFixed(1)}`);
  assert.ok(Math.hypot(s.vx, s.vy) < .05 && !s.crashed);
});

test('at idle she taxis slowly, below the handbook\'s 6-7 knots', () => {
  const w = calm(), s = started(w);
  const h = run(s, w, 40, { throttle: 0 });
  assert.ok(h.speed > .8 && h.speed < 3.6, `idle taxi ${h.speed.toFixed(2)} m/s`);
  assert.equal(h.phase, 'tomgang');
});

test('full power: she plows, gets over the hump onto the step and lifts off', () => {
  const w = calm(), s = started(w); s.notch = 1;
  const seen = new Set(); let lift = null, x0 = s.x, maxPitchPlow = 0, plowSpray = 0, stepSpray = 0;
  run(s, w, 40, (h, _, t) => {
    seen.add(h.phase);
    if (h.phase === 'pløjer') plowSpray = Math.max(plowSpray, s.spray); if (h.phase === 'på trinet') stepSpray = Math.max(stepSpray, s.spray);
    if (h.phase === 'pløjer') maxPitchPlow = Math.max(maxPitchPlow, h.pitch);
    if (!lift && h.height > 1) lift = { t, d: s.x - x0, v: h.airspeed };
    return { throttle: 1, pitch: h.airspeed > 21 && h.height < .5 ? -.6 : 0 };
  });
  for (const p of ['pløjer', 'på trinet', 'i luften']) assert.ok(seen.has(p), `went through ${p}: ${[...seen]}`);
  assert.ok(plowSpray > .5 && stepSpray > .2, `spray plowing ${plowSpray.toFixed(2)}, on the step ${stepSpray.toFixed(2)}`);
  assert.ok(maxPitchPlow > 3.5 * D, `nose up while plowing ${(maxPitchPlow / D).toFixed(1)}°`);
  assert.ok(lift && lift.t > 7 && lift.t < 25, `lift-off after ${lift?.t?.toFixed(1)} s`);
  assert.ok(lift.d > 120 && lift.d < 420, `take-off run ${lift.d.toFixed(0)} m (handbook-type figure 237-358 m)`);
  assert.ok(lift.v > 20 && lift.v < 28, `lift-off at ${lift.v.toFixed(1)} m/s`);
  assert.ok(!s.crashed, s.crashed);
});

test('she climbs about as a real one on floats does, and has her top speed', () => {
  const w = calm(), s = flying(w, 300, 31);
  const h = run(s, w, 40, h => ({ throttle: 1, pitch: clamp((h.airspeed - 31) * -.06, -1, 1) }));
  assert.ok(h.climb > 3.2 && h.climb < 5.6, `climb ${h.climb.toFixed(2)} m/s at ${h.airspeed.toFixed(1)} m/s (4.2-4.7)`);
  const f = flying(w, 300, 45);
  const g = run(f, w, 90, holdClimb(0, 1));
  assert.ok(g.airspeed > 44 && g.airspeed < 55, `top speed ${g.airspeed.toFixed(1)} m/s (about 51)`);
  assert.ok(Math.abs(g.climb) < .5, `level ${g.climb.toFixed(2)}`);
});

test('she stalls when slowed too far, lower with flaps', () => {
  const stallAt = notch => {
    const w = calm(), s = flying(w, 400, 30); s.notch = notch;
    let at = null;
    run(s, w, 60, (h, _, t) => { if (h.stall && at == null) at = h.airspeed; return { throttle: 0, pitch: -Math.min(1, .2 + t / 15) }; }, { difficulty: 'hard' });
    return at;
  };
  const clean = stallAt(0), full = stallAt(2);
  assert.ok(clean > 19 && clean < 27, `clean stall at ${clean?.toFixed(1)} m/s (23.7)`);
  assert.ok(full > 15 && full < clean - 1.5, `flaps 50° stall at ${full?.toFixed(1)} m/s (19)`);
});

test('a gentle landing on the water: soft, and she comes to rest', () => {
  const w = calm(), s = flying(w, 15, 25); s.notch = 2; s.flaps = 1;
  const h = run(s, w, 70, h => h.height > 1.2 ? { throttle: .2, pitch: clamp(-(-.7 - h.climb) * .3, -1, 1) }
    : { throttle: 0, pitch: clamp(-(-.4 - h.climb) * .4, -1, 1) });
  assert.ok(!s.crashed, s.crashed);
  assert.ok(['blød', 'fast'].includes(s.landing), `landing ${s.landing}`);
  assert.ok(h.speed < 4, `slowed to ${h.speed.toFixed(1)} m/s`);
});

// A touchdown is judged against the water she meets, not the level sea: a
// surface rising at her makes a gentle descent hard, one falling away from her
// softens a steep one.
test('in waves the touchdown is judged against the moving surface', () => {
  const land = (rise, fall) => {
    const w = calm({ water: (x, y, t) => rise * t }), s = flying(w, 1.6, 25);
    s.z = -P.CARD.floats.keel + .12; s.vz = -fall; s.notch = 1; s.flaps = .5;
    let first = null;
    run(s, w, 1.5, (h, st) => { if (st.touch && !first) first = { ...st.touch }; return { throttle: 0 }; }, { waveHeight: 0 });
    return first;
  };
  const up = land(2.6, .4), away = land(-2.4, 2.9);
  assert.ok(up && up.sink > 2.4, `water rising at her: sink ${up?.sink.toFixed(2)} m/s (she fell ${up?.fall.toFixed(2)})`);
  assert.ok(away && away.sink < 1.6 && away.fall > 2.4, `water falling away: sink ${away?.sink.toFixed(2)} m/s (she fell ${away?.fall.toFixed(2)})`);
});

test('flown into the water hard she is wrecked', () => {
  const w = calm(), s = flying(w, 12, 35);
  run(s, w, 20, { throttle: 0, pitch: .6 }, { difficulty: 'hard' });
  assert.ok(s.crashed, `landing ${s.landing}`);
});

test('drifting at idle she turns her nose into the wind', () => {
  const w = calm({ wind: () => [0, -8] }), s = started(w, { theta: 0 });
  run(s, w, 60, { throttle: 0 }, { difficulty: 'hard' });
  const t = A.angles(s.q).theta;
  assert.ok(Math.abs(A.clamp(t, -4, 4) - Math.PI / 2) < 35 * D, `heading ${(t / D).toFixed(0)}° (wind from 90°)`);
});

test('on Easy she keeps her heading on a takeoff run across the wind', () => {
  const w = calm({ wind: () => [0, -8] }), s = started(w, { theta: 0 });
  const h0 = s.easyHeading ?? A.angles(s.q).theta, off = () => Math.abs(Math.atan2(Math.sin(A.angles(s.q).theta - h0), Math.cos(A.angles(s.q).theta - h0)));
  let worst = 0;
  // The first two seconds she is too slow for any rudder to bite. At lift-off speed the pilot raises the nose;
  // once off the water she crabs into the wind, as she should (atan(8/28) is 16°).
  run(s, w, 40, (h, _, t) => { if (s.onWater && !s.flown && t > 2) worst = Math.max(worst, off()); return { throttle: 1, pitch: h.airspeed > 25 ? -.6 : 0 }; });
  assert.ok(s.flown, 'she flew');
  assert.ok(worst < 15 * D, `swung ${(worst / D).toFixed(0)}°`);
});

test('on the step with the nose held too low she porpoises', () => {
  const w = calm(), s = started(w);
  let worst = 0;
  run(s, w, 40, h => { worst = Math.max(worst, s.porpoise); return { throttle: 1, pitch: h.phase === 'på trinet' ? .7 : 0 }; }, { difficulty: 'hard' });
  assert.ok(worst > .25 || /næsen|kolbøtte|kæntret/.test(s.crashed || ''), `porpoise ${worst.toFixed(2)} ${s.crashed || ''}`);
});

test('the keys: F steps the flaps, G lifts the water rudders', () => {
  const w = calm(), s = P.create(w, {});
  assert.equal(P.tap('KeyF', s), 'Flaps 25°'); assert.equal(P.tap('KeyF', s), 'Flaps 50°'); assert.equal(P.tap('KeyF', s), 'Flaps op');
  assert.equal(P.tap('KeyG', s), 'Vandror oppe'); assert.equal(P.tap('KeyX', s), null);
});

test('rough water and wild controls never break the numbers', () => {
  const sea = (x, y, t) => ({ height: .45 * Math.sin(x * .35 - t * 1.8) + .2 * Math.sin(y * .5 + t), slopeX: .16 * Math.cos(x * .35 - t * 1.8), slopeY: .1 * Math.cos(y * .5 + t), vx: 0, vy: 0, vz: 0 });
  const w = calm({ water: (x, y, t) => sea(x, y, t).height, wind: () => [6, 3] }); w.sea = sea;
  for (const mode of ['easy', 'hard']) {
    const s = started(w); let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1;
    run(s, w, 60, () => ({ throttle: (rnd() + 1) / 2, pitch: rnd(), roll: rnd(), yaw: rnd() }), { difficulty: mode, waveHeight: .9 });
    for (const v of [s.x, s.y, s.z, s.vx, s.vy, s.vz, ...s.q, ...s.w, s.spray, s.propSpray, s.rpm, s.thrust, s.airspeed]) assert.ok(Number.isFinite(v), `${mode}: ${v}`);
    const h = P.hud(s, w);
    for (const k of ['speed', 'height', 'climb', 'pitch', 'roll', 'rpm']) assert.ok(Number.isFinite(h[k]), `${mode} hud ${k}`);
  }
});

test('she starts on open water facing the longest free run, and a quay at speed is a crash',()=>{
 // A bay: land everywhere north of y=0 and west of x=-100; open water elsewhere.
 const land=(x,y)=>y>0||x<-100?1:null;
 const world=A.world({water:()=>0,sea:()=>({height:0,slopeX:0,slopeY:0,vx:0,vy:0,vz:0}),ground:land,wind:()=>[0,0]});
 const s=P.create(world,{x:-90,y:5,theta:Math.PI/2,place:true});
 assert.equal(land(s.x,s.y),null,'not on land');
 for(let k=0;k<8;k++){const a=k*Math.PI/4;assert.equal(land(s.x+Math.cos(a)*P.CARD.span,s.y+Math.sin(a)*P.CARD.span),null,'a wingspan clear');}
 const ang=A.angles(s.q);
 assert.ok(Math.sin(ang.theta)<.5,'not facing the shore: '+ang.theta);
 // Full power straight at the shore: she must not slide up it unharmed.
 const t=P.create(world,{x:200,y:-120,z:1.2,theta:Math.PI/2});t.engineOn=true;t.engineStart=1;
 for(let i=0;i<60*40&&!t.crashed;i++)P.step(t,{throttle:1,pitch:0},world,1/60,{difficulty:'easy'});
 assert.ok(t.crashed,'crashed');assert.match(t.crashed,/land|kæntret|kolbøtte/);
 assert.equal(t.airspeed,0);
});

test('in a fast turn on the step the outside float dips', () => {
  const w = calm(), s = started(w, { theta: 0 });
  let roll = 0, turned = 0, last = A.angles(s.q).theta;
  // Right pedal on the step (Hard: nobody helps): she turns right, the left wing goes down.
  run(s, w, 16, (h, _, t) => { const th = A.angles(s.q).theta; turned += Math.atan2(Math.sin(th - last), Math.cos(th - last)); last = th; if (t > 7) roll = Math.min(roll, A.angles(s.q).roll); return { throttle: h.speed > 13 ? .55 : 1, yaw: t > 6 && h.speed > 12 ? 1 : 0 }; }, { difficulty: 'hard' });
  assert.ok(!s.crashed && turned < -1, `turned right ${(turned / D).toFixed(0)}°`);
  assert.ok(roll < -.8 * D, `outside float down ${(roll / D).toFixed(1)}°`);
});

test('glassy water holds on to the floats: a longer run than a light chop', () => {
  const runTo = env => { const w = calm(), s = started(w); s.notch = 1; const x0 = s.x; let d = null;
    run(s, w, 40, h => { if (d == null && h.height > 1) d = s.x - x0; return { throttle: 1, pitch: h.airspeed > 21 && h.height < .5 ? -.6 : 0 }; }, env); return d; };
  const glassy = runTo({ waveHeight: 0, wind: 0 }), chop = runTo({ waveHeight: .25, wind: 4 });
  assert.ok(glassy > chop * 1.03, `glassy ${glassy?.toFixed(0)} m, chop ${chop?.toFixed(0)} m`);
});

test('the free run she is started on is clear of things standing in the water', () => {
  // Open water, but a pier from (150,-30) to (150,30) across the line east.
  const pier = (x, y, r = 0) => Math.abs(x - 150) < 2 + r && Math.abs(y) < 30 + r ? 'ramte en bro' : null;
  const world = A.world({ obstacles: (x, y, z, r) => pier(x, y, r), wind: () => [-6, 0] });
  const s = P.create(world, { x: 0, y: 0, theta: 0, place: true });
  const th = A.angles(s.q).theta;
  for (let d = 0; d < 500; d += 10) assert.equal(pier(s.x + Math.cos(th) * d, s.y + Math.sin(th) * d), null, `pier at ${d} m`);
});

// A wreck lies as she met the water: nose first at speed she goes over onto
// her back, banked hard onto her side, flat and hard down by the nose.
test('just over the water the wing drags less: ground effect', () => {
  // The same glide at idle, at 30 m/s, a few metres up and high up: low down she keeps more speed.
  const loss = z => { const w = calm(), s = flying(w, z, 30); s.rpm = 700; run(s, w, .5, { throttle: 0 }); assert.ok(!s.crashed && !s.onWater, `still flying at ${z} m`); return 30 - Math.hypot(s.vx, s.vy, s.vz); };
  const low = loss(3.2), high = loss(80);
  assert.ok(low < high * .97, `loses ${low.toFixed(2)} m/s low and ${high.toFixed(2)} m/s high`);
  // The curve the FAA handbooks give, and measured from the high wing, not the keel.
  const b = P.CARD.span;
  assert.ok(Math.abs(A.groundFactor(b / 4, b) - .765) < .01 && Math.abs(A.groundFactor(b / 10, b) - .524) < .01 && A.groundFactor(b, b) === 1);
  const wing = P.CARD.wing.height - P.CARD.floats.keel;
  assert.ok(wing > 2.4, `the wing stands ${wing.toFixed(2)} m over the keel`);
});

test('on Easy she flares herself over the water and touches down softly', () => {
  // A normal approach: full flaps, a quarter throttle, 26 m/s held with the stick (1.3 times
  // the stall). Below 6 m the pilot lets go of the stick.
  const land = difficulty => {
    const w = calm(), s = flying(w, 20, 26); s.notch = 2; s.flaps = 1; s.q = A.Q.fromEuler(0, -2 * D, 0); s.vz = -2;
    let touch = null;
    run(s, w, 40, h => { if (!touch && s.touch) touch = { ...s.touch, landing: s.landing }; return { throttle: .25, pitch: h.height > 6 ? clamp((26 - h.airspeed) * .2, -1, 1) : 0 }; }, { difficulty });
    return { touch, s };
  };
  const easy = land('easy'), hard = land('hard');
  assert.equal(easy.touch?.landing, 'blød', `Easy touched down ${easy.touch?.landing}, sink ${easy.touch?.sink?.toFixed(2)} m/s`);
  assert.ok(!easy.s.crashed, easy.s.crashed || '');
  // On Hard no one flares for her.
  assert.ok(!hard.touch || hard.touch.sink > easy.touch.sink + .3, `Hard ${hard.touch?.sink?.toFixed(2)} against Easy ${easy.touch.sink.toFixed(2)} m/s`);
});

test('on Hard, let go at cruise, she keeps nearly level, and a bank comes back slowly', () => {
  // As a Cessna: rigged against the torque at cruise, a dihedral effect that rolls her out of a slip.
  const go = bank => {
    const w = calm(), s = flying(w, 300, 37); s.throttle = .65; s.rpm = 2300; s.q = A.Q.fromEuler(0, 0, bank * D);
    let worst = 0;
    run(s, w, 25, h => { worst = Math.max(worst, Math.abs(h.roll)); return { throttle: .65, pitch: clamp(h.climb * .15 + s.w[1] * .5, -1, 1) }; }, { difficulty: 'hard' });
    return { worst, end: A.angles(s.q).roll };
  };
  const level = go(0), banked = go(10);
  assert.ok(level.worst < 15 * D, `from level she rolled to ${(level.worst / D).toFixed(0)}°`);
  assert.ok(banked.worst < 25 * D, `from 10° she rolled to ${(banked.worst / D).toFixed(0)}°`);
});

test('a wreck that comes down on a boat slides off it into the water beside it', () => {
  // A moored hull 6 m round, with a mast, ahead of her: she flies into the mast.
  const hull = (x, y, z, r) => Math.hypot(x - 40, y) < 6 + r && z < 14 ? 'ramte en mast' : null;
  const w = calm({ obstacles: hull }), s = started(w);
  s.x = 0; s.y = 0; s.vx = 30; s.z = 6; s.flown = true; s.onWater = false; s.q = A.Q.fromEuler(0, 2 * D, 0);
  run(s, w, 3, { throttle: .8 });
  assert.ok(s.crashed, 'she hit the mast');
  s.x = 40; s.y = .5; // as the game finds her: down on the deck
  for (let i = 0; i < 30 * 60; i++) P.step(s, {}, w, dt, {});
  const r = P.CARD.span / 2;
  assert.equal(hull(s.x, s.y, w.water(s.x, s.y, s.time) + .3, r), null, `still on the hull at ${s.x.toFixed(1)}, ${s.y.toFixed(1)}`);
  assert.ok(Math.hypot(s.x - 40, s.y) < 6 + r + 4, `she lies right beside it, not far off: ${Math.hypot(s.x - 40, s.y).toFixed(1)} m`);
});

test('a wreck lies as she met the water: on her back, on her side or by the nose', () => {
  const wreck = (pitch, roll, vz) => {
    const w = calm(), s = started(w);
    s.vx = 30; s.z = 1.4; s.flown = true; s.onWater = false;
    s.q = A.Q.fromEuler(0, pitch * D, roll * D); s.vz = vz;
    run(s, w, 1, { throttle: 1 });
    assert.ok(s.crashed, `crashed at pitch ${pitch} roll ${roll}`);
    assert.equal(s.phase, 'havari');
    for (let i = 0; i < 10 * 60; i++) P.step(s, {}, w, dt, {});
    return { a: A.angles(s.q), under: w.water(s.x, s.y, s.time) - s.z, how: s.wreck.how };
  };
  const dive = wreck(-25, 0, -9), bank = wreck(2, 45, -3), flat = wreck(3, 0, -6);
  assert.ok(Math.abs(dive.a.roll) > 150 * D, `dive: on her back, roll ${(dive.a.roll / D).toFixed(0)}° (${dive.how})`);
  assert.ok(Math.abs(bank.a.roll) > 60 * D && Math.abs(bank.a.roll) < 110 * D, `bank: on her side, roll ${(bank.a.roll / D).toFixed(0)}° (${bank.how})`);
  assert.ok(flat.a.pitch < -12 * D && Math.abs(flat.a.roll) < 30 * D, `flat: by the nose, pitch ${(flat.a.pitch / D).toFixed(0)}° (${flat.how})`);
  for (const k of [dive, bank, flat]) assert.ok(k.under > .1, `half under: ${k.under.toFixed(2)} m`);
});

test('without the weather given, she reads glassy or rough water off the sea and the wind', () => {
  const flat = calm(), choppy = calm({ water: (x, y, t) => .15 * Math.sin(x * 1.3 + t * 2) + .1 * Math.sin(y * 1.1) }), windy = calm({ wind: () => [5, 0] });
  const look = w => { const s = started(w); run(s, w, 1, { throttle: 0 }); return s.glassy; };
  assert.equal(look(flat), true); assert.equal(look(choppy), false); assert.equal(look(windy), false);
});

test('the height limit and the map edge hold her in', () => {
  const w = calm({ ceiling: 300, edge: (x, y) => x > 2000 ? { nx: -1, ny: 0 } : null });
  const s = started(w); s.z = 299; s.vx = 35; s.flown = true; s.onWater = false; s.rpm = 2600; s.engineOn = true; s.easyHold = 10 * D;
  const seen = new Set(); let top = 0;
  for (let i = 0; i < 60 * 90 && !s.crashed; i++) { P.step(s, { throttle: 1, roll: 0 }, w, dt, {}); for (const e of s.events.splice(0)) seen.add(e); top = Math.max(top, s.z); }
  assert.ok(seen.has('loft'), 'told of the ceiling');
  assert.ok(top < 330, `stayed near the ceiling: ${top.toFixed(0)} m`);
  assert.ok(seen.has('kant') && s.x < 2100, `held at the edge, x ${s.x.toFixed(0)}`);
});

// A short chop of a wind sea: three trains 5-10 m long, with the significant
// height given (four standard deviations), their slopes and orbital speeds.
function chop(H) {
  const trains = [[5, .3, 1.1], [7.5, -.4, 2.3], [10, .15, 4.1]], a = H / 4 * Math.sqrt(2 / trains.length), g = 9.82;
  const sea = (x, y, t) => {
    let height = 0, slopeX = 0, slopeY = 0, vx = 0, vy = 0, vz = 0;
    for (const [L, d, ph] of trains) {
      const k = 2 * Math.PI / L, w = Math.sqrt(g * k), cx = Math.cos(d), cy = Math.sin(d), th = k * (x * cx + y * cy) - w * t + ph;
      height += a * Math.cos(th); slopeX -= a * k * Math.sin(th) * cx; slopeY -= a * k * Math.sin(th) * cy;
      const u = a * w * Math.cos(th); vx += u * cx; vy += u * cy; vz += a * w * Math.sin(th);
    }
    return { height, slopeX, slopeY, vx, vy, vz };
  };
  return calm({ water: (x, y, t) => sea(x, y, t).height, sea });
}

test('the floats feel a short chop: on the step she pounds, harder the higher it is', () => {
  const pound = H => {
    const w = chop(H), s = started(w); s.notch = 1;
    let prev = s.vz, sum = 0, n = 0, slams = 0, was = false;
    run(s, w, 20, (h, st, t) => {
      if (t > 8) { const az = (st.vz - prev) / dt; sum += az * az; n++; const hit = st.slam > .3; if (hit && !was) slams++; was = hit; }
      prev = st.vz;
      return { throttle: h.airspeed > 16.5 ? .25 : 1, pitch: 0 };
    }, { waveHeight: H, wind: 4 });
    return { rms: Math.sqrt(sum / Math.max(1, n)) / 9.82, slams, crashed: s.crashed, finite: [s.x, s.z, s.vz, ...s.q].every(Number.isFinite) };
  };
  const flat = pound(0), light = pound(.15), more = pound(.3);
  for (const r of [flat, light, more]) assert.ok(!r.crashed && r.finite, JSON.stringify(r));
  assert.ok(flat.rms < .05 && flat.slams === 0, `calm: ${flat.rms.toFixed(2)} g, ${flat.slams} slams`);
  assert.ok(light.rms > .3 && light.slams >= 5, `15 cm chop: ${light.rms.toFixed(2)} g, ${light.slams} slams in 12 s`);
  assert.ok(more.rms > light.rms, `30 cm chop pounds harder: ${more.rms.toFixed(2)} g against ${light.rms.toFixed(2)} g`);
});

test('the floats are V-bottomed: they report their wetted length for the wake, and float a little deeper than a flat bottom would', () => {
  const w = calm(), s = P.create(w, {});
  run(s, w, 6, {});
  assert.equal(s.floatWet.length, 2);
  for (const f of s.floatWet) {
    assert.ok(f.length > 2.5 && f.length < P.CARD.floats.length, `wetted length ${f.length.toFixed(2)} m`);
    assert.ok(f.draft > .25 && f.draft < .4 && f.beam > .5 && f.beam <= P.CARD.floats.width + 1e-9, JSON.stringify(f));
    assert.ok(Math.abs(Math.abs(f.y) - P.CARD.floats.y) < 1e-9);
  }
  // In the air the floats are dry.
  const a = flying(w, 200, 30); run(a, w, .5, { throttle: .6 });
  assert.equal(a.floatWet.length, 0);
});

test('her nose stands as filmed: nearly level at rest, 10-12 degrees over the hump, 3-6 on the step', () => {
  const w = calm(), rest = P.create(w, {});
  run(rest, w, 10, {});
  const s = started(w); let plow = 0; const step = [];
  run(s, w, 14, h => {
    if (h.phase === 'pløjer') plow = Math.max(plow, h.pitch);
    if (h.phase === 'på trinet' && h.airspeed > 12 && h.airspeed < 18) step.push(h.pitch);
    return { throttle: 1 };
  });
  const r = A.angles(rest.q).pitch / D, top = plow / D, planing = step.reduce((a, b) => a + b, 0) / step.length / D;
  assert.ok(r > 0 && r < 2.5, `at rest ${r.toFixed(1)}°`);
  // Taxiing at idle she stays as level as at rest, as in the films (0-2°).
  for (const difficulty of ['easy', 'hard']) {
    const t = started(w); let hi = -1;
    run(t, w, 15, (h, _, time) => { if (time > 5) hi = Math.max(hi, h.pitch); return { throttle: 0 }; }, { difficulty });
    assert.ok(hi / D < 3, `${difficulty}: idle taxi ${(hi / D).toFixed(1)}°`);
  }
  assert.ok(top > 10 && top < 12.5, `over the hump ${top.toFixed(1)}°`);
  assert.ok(planing > 3 && planing < 6, `on the step ${planing.toFixed(1)}°`);
});

test('her gauges have what a 172 shows: fuel burning about 8 gallons an hour in cruise, oil in the green, and a dry tank stops the engine', () => {
  const w = calm(), s = flying(w, 300, 40); s.oilTemp = 150;
  const f0 = s.fuel; const h = run(s, w, 120, h => ({ throttle: .75, pitch: clamp(-(0 - h.climb) * .25, -1, 1) }));
  const gph = (f0 - s.fuel) * 30;
  assert.ok(gph > 6.5 && gph < 9.5, `burns ${gph.toFixed(1)} gal/h at 75 % gas`);
  assert.ok(h.oilPressure > 60 && h.oilPressure < 90, `oil ${h.oilPressure.toFixed(0)} psi`);
  assert.ok(h.oilTemp > 150 && h.oilTemp < 245, `oil ${h.oilTemp.toFixed(0)} °F`);
  assert.ok(Math.abs(h.groundSpeed - Math.hypot(s.vx, s.vy)) < 1e-9 && h.flapDeg === 0 && Number.isFinite(h.altitude));
  s.fuel = .001; run(s, w, 2, { throttle: 1 });
  assert.equal(s.engineOn, false); assert.ok(s.events.includes('tom tank'));
});

test('easy and hard differ plainly: on easy she lifts off, climbs, holds her height and levels her wings by herself; on hard she does none of it', () => {
  const w = calm(), out = {};
  for (const difficulty of ['easy', 'hard']) {
    const s = started(w), env = { difficulty }; s.notch = 1; let off = null;
    run(s, w, 25, (h, _, t) => { if (off == null && !s.onWater && s.z > 2) off = t; return { throttle: 1 }; }, env);
    run(s, w, 20, { throttle: 1 }, env);
    const z0 = s.z; let drift = 0;
    run(s, w, 30, () => { drift = Math.max(drift, Math.abs(s.z - z0)); return { throttle: .75 }; }, env);
    run(s, w, 1, { throttle: .75, roll: 1 }, env); run(s, w, 6, { throttle: .75 }, env);
    out[difficulty] = { off, drift, roll: Math.abs(A.angles(s.q).roll / D), crashed: s.crashed };
  }
  const e = out.easy, h = out.hard;
  assert.ok(!e.crashed && e.off != null && e.off < 20, `easy lifts off by herself: ${e.off}`);
  assert.ok(h.off == null || h.off > e.off + 5, `hard does not lift her off for you: ${h.off}`);
  assert.ok(e.drift < 15, `easy holds her height within ${e.drift.toFixed(1)} m`);
  assert.ok(e.roll < 3, `easy levels her wings: ${e.roll.toFixed(1)}°`);
});

test('easy forgives a firmer touchdown than hard', () => {
  for (const [difficulty, want] of [['easy', 'fast'], ['hard', 'hård']]) {
    const w = calm(), s = flying(w, 1.5, 30); s.vz = -2.6; let first = null;
    run(s, w, 3, () => { if (!first && s.touch) first = s.landing; return { throttle: 0 }; }, { difficulty });
    assert.equal(first, want, `${difficulty}: touched down ${first}`);
  }
});
