'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

// The windsurfer follows the class she is modelled on: a board of 2.20 x .95 m,
// 196 litres and 11.25 kg, an 8 m² sail and a mast of about 4.9 m. Those are held
// to within 5 per cent, and so are the 30 knots with a fin and 34 with a foil.
// How she planes, gybes and comes up again is judged from film.
const KNOT = .514444, D = Math.PI / 180, dt = sim.fixedDt, Board = sim.board;
const sea = (speed, waveHeight = 0, difficulty = 'easy') => ({ speed, direction: 0, gusts: 0, waveHeight, chop: waveHeight ? .35 : 0, shelter: false, difficulty, boatId: 'windsurfer', seed: 4 });
// A course so many degrees off the wind, with the wind over the starboard side.
const course = off => Math.PI / 2 + off * D, turn = a => Math.atan2(Math.sin(a), Math.cos(a));
const speed = s => Math.hypot(s.vx, s.vy) / KNOT;
const between = (value, low, high, what) => assert.ok(value >= low && value <= high, `${what}: ${value} is outside ${low} to ${high}`);
const within = (value, wanted, share, what) => between(value, wanted * (1 - share), wanted * (1 + share), what);
function board(off, env, { knots = 4, ...kit } = {}) {
  const theta = course(off), s = sim.createBoat('windsurfer', { x: 0, y: -13000, theta, vx: knots * KNOT * Math.cos(theta), vy: knots * KNOT * Math.sin(theta) }, env);
  return { s, env, kit, off };
}
// Sails for a while. `off` is the course she is held to, and `orders` what the sailor is asked.
function sail(b, seconds, orders = {}, each) {
  for (let i = 1; i <= Math.round(seconds / dt); i++) {
    const wrong = turn(course(b.off) - b.s.theta), more = typeof orders === 'function' ? orders(b.s, i * dt) : orders;
    sim.stepBoat(b.s, { steer: more.steer ?? Math.max(-1, Math.min(1, -wrong * 2.2)), steerDigital: false, trim: 0, crewPose: 2, difficulty: b.env.difficulty,
      motor: { throttle: 1, ...b.kit, ...more } }, b.env, dt);
    each?.(b.s, i * dt);
  }
  return b.s;
}
const lever = s => sim.board.leverFor(s.motor?.best ?? .8);
const best = (wind, kit, courses) => Math.max(...courses.map(off => speed(sail(board(off, sea(wind), kit), 45))));

test('board, sail and mast have the published size and weight', () => {
  const c = sim.profiles.get('windsurfer'), L = require('../assets/simulation/powerboat-lines');
  assert.equal(c.length, 2.20); assert.equal(c.beam, .95);
  within(c.flotationVolume * 1000, 196, .05, 'litres');
  between(c.hullMass + c.equipmentMass, 11.25, 14, 'board with fin, straps and mast foot');
  assert.equal(c.sail.area, 8); within(c.sail.luff, 4.9, .05, 'mast');
  assert.ok(L);
  // Afloat with a man on it the board stays well above the water.
  const s = sail(board(90, sea(3)), 10, { throttle: 0 });
  within(s.hydro.weight / 9.81, 12.4 + .6 + .1 + 80 + 9.8, .05, 'all of her');
  between(-s.heave, 0, .06, 'how deep she lies');
});

test('she does 30 knots with a fin and 34 with a foil', () => {
  within(best(13, {}, [120, 130]), 30, .05, 'top with the fin');
  within(best(17, { foil: true }, [140, 150]), 34, .05, 'top with the foil');
});

test('she glides in light air and planes from about 12 knots of wind', () => {
  const light = sail(board(90, sea(4)), 40), more = sail(board(90, sea(7)), 40);
  between(speed(light), 2.5, 6, 'knots in 4 m/s');
  between(light.motor.strap, 0, .1, 'he stands by the mast');
  between(speed(more), 17, 24, 'knots in 7 m/s');
  assert.ok(more.motor.strap > .95 && more.motor.rig.hooked > .95, 'he is in the straps and hangs in the harness');
  assert.ok(more.motor.wetArea < light.motor.wetArea * .5, 'less than half the bottom is wet');
  between(more.pitch / D, .2, 5, 'nose a little up');
});

test('each sail has its wind: the big one in light air, the small one in a blow', () => {
  const light = [5, 9].map(area => speed(sail(board(90, sea(7)), 40, { sail: area })));
  assert.ok(light[1] > light[0] + 6, `9 m² beats 5 m² in 7 m/s: ${light}`);
  const blow = [5, 9].map(area => speed(sail(board(90, sea(15)), 40, { sail: area })));
  assert.ok(blow[0] > blow[1] + 5, `5 m² beats 9 m² in 15 m/s: ${blow}`);
  // Every sail is a craft of its own: area, mast, boom and weight all grow.
  const c = [4, 5, 6, 7, 8, 9].map(area => { const s = sail(board(90, sea(8)), .1, { sail: area }); return sim.physics.configFor(s); });
  for (let i = 1; i < 6; i++) for (const what of ['area', 'luff', 'boom', 'rig']) assert.ok(c[i].sail[what] > c[i - 1].sail[what], what);
  for (const x of c) assert.equal(x.crewMass, 80 + x.sail.rig);
});

test('on the foil the board leaves the water and rides level half a metre up', () => {
  const b = board(100, sea(8, .3), { foil: true }), s = sail(b, 15);
  let low = 9, high = -9, dry = true;
  sail(b, 15, {}, q => { low = Math.min(low, q.heave); high = Math.max(high, q.heave); dry &&= q.motor.wetArea < .02; });
  assert.ok(dry, 'the bottom stays dry'); between(low, .35, .7, 'lowest'); between(high, .4, .8, 'highest');
  between(Math.abs(s.pitch / D), 0, 4, 'pitch'); between(speed(s), 18, 28, 'knots in 8 m/s');
  // In too little wind the wing stays under her.
  assert.ok(sail(board(100, sea(3.5), { foil: true }), 25).heave < .05);
});

test('the rig steers her: forward to bear off, aft to luff', () => {
  const rake = steer => { const b = board(90, sea(5)); sail(b, 12); return sail(b, .8, { steer }).motor.rig.rake; };
  // Wind over the starboard side, so to starboard is to luff.
  const luff = rake(1), bear = rake(-1);
  assert.ok(luff > bear + 4 * D, `rake ${luff / D} to luff and ${bear / D} to bear off`);
  const b = board(90, sea(9)), s = sail(b, 20), from = s.theta; sail(b, 1, { steer: 1 });
  assert.ok(turn(s.theta - from) < -12 * D, 'right turns her to starboard');
  assert.ok(s.heel > 4 * D, 'and his feet press the inner rail down');
});

// On film a carved gybe takes about six seconds, from clew first to the sail on its
// new side (GetWindsurfing, "Carve Gybe Demo", 0:09 to 0:15). The film of the tack
// (Windsurf University, "How To Tack") is cut and has pauses in it, so there the
// time is a judgement: the same number of steps, and so about as long.
test('she tacks and gybes with the sail on its new side within seven seconds', () => {
  for (const [name, wind, from, to, act] of [['tack', 6, 60, -60, 'tack'], ['gybe', 9, 125, -125, 'gybe']]) for (const difficulty of ['easy', 'hard']) {
    const b = board(from, sea(wind, .2, difficulty), { throttle: difficulty === 'hard' ? .72 : 1 }), s = sail(b, 15), side = s.motor.lee;
    b.off = to; let seen = false, done = 0;
    sail(b, 9, {}, (q, t) => { seen ||= q.motor.act === act; if (!done && q.motor.act === 'sail' && q.motor.lee === -side && q.motor.power > .9) done = t; });
    assert.ok(seen, name + ' ' + difficulty + ' is seen'); between(done, 3, 7, name + ' ' + difficulty + ', seconds');
    assert.equal(Math.sign(s.motor.rig.sheet), -side);
  }
});

test('hauled too hard on Svær he is thrown in, and the wind lifts him up again', () => {
  const b = board(100, sea(12, .3, 'hard')), acts = new Set(); let fell = 0, up = 0;
  // He planes with the boom where it pulls best, and then hauls it all the way in.
  sail(b, 30, (s, t) => ({ throttle: up ? .4 : t < 12 ? lever(s) : 1 }), (s, t) => { acts.add(s.motor.act); if (!fell && s.motor.act === 'fall') fell = t; if (fell && !up && s.motor.act === 'sail') up = t; });
  // He swims the rig round until the mast lies to windward. Then, in this much
  // wind, the sail tears him up out of the water.
  assert.ok(fell > 0, 'he falls'); between(up - fell, 3.5, 7.5, 'seconds until he sails again');
  assert.ok(['fall', 'swim', 'climb', 'sail'].every(act => acts.has(act))); assert.equal(b.s.motor.start, true, 'by water start');
  // On Let he eases the sail himself in the same wind.
  let thrown = 0; sail(board(100, sea(12, .3)), 30, {}, s => { thrown += s.motor.notice === 'thrown'; });
  assert.equal(thrown, 0);
});

test('in light air he climbs up and hauls the sail out of the water by its rope', () => {
  const b = board(90, sea(3)); sail(b, 5); b.s.heel = 1.3;
  let up = 0, start = null; sail(b, 14, {}, (s, t) => { if (s.motor.act === 'climb') start = s.motor.start; if (start !== null && !up && s.motor.act === 'sail') up = t; });
  // On film the pull alone takes 24 seconds ("How to Uphaul the sail", 0:46 to 1:10).
  // Let shows the same steps in half the time.
  assert.equal(start, false); between(up, 10, 15, 'seconds'); between(b.s.motor.rig.wet, 0, .05, 'the sail is out of the water');
});

test('pumping gets her up much earlier, and he does not tire', () => {
  const at = pump => { const b = board(100, sea(6.6, .1), { knots: 0 }); let when = 99; sail(b, 30, (s, t) => ({ horn: pump && t > 5 && t < 18 }), (s, t) => { if (when === 99 && speed(s) > 12) when = t; }); return when; };
  const [without, pumped] = [at(false), at(true)];
  assert.ok(pumped < without - 1, `planing after ${pumped} s against ${without}`);
  // Pumped all the while, she comes up on the plane in a breeze she cannot plane in
  // without it, and after half a minute he still pumps as hard as at the start.
  const b = board(100, sea(6, .15)), s = sail(b, 30, { horn: true }); assert.ok(speed(s) > 15, `pumped in 6 m/s: ${speed(s)} knots`); assert.ok(s.motor.pump > .9, 'still pumping');
  const lazy = sail(board(100, sea(6, .15)), 30); assert.ok(speed(lazy) < 8, `without pumping in 6 m/s: ${speed(lazy)} knots`);
  // On the foil the legs drive it up and out of the water in a light breeze.
  const f = board(100, sea(5, .15), { foil: true }); sail(f, 12, { horn: true }); assert.ok(f.s.motor.lift > .4, `foil after 12 s of pumping in 5 m/s: lift ${f.s.motor.lift}`);
});

test('ten wild trips in all kinds of wind and sea stay sound', () => {
  let seed = 7; const any = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 10; i++) {
    const env = sea(3 + any() * 15, any() * 1.6, any() < .6 ? 'hard' : 'easy'), kit = { sail: 4 + Math.floor(any() * 6), foil: any() < .6 }, wild = any();
    const b = board(any() * 340 - 170, env, kit), s = sail(b, 20, (q, t) => ({ throttle: Math.abs(Math.sin(t * wild)), bow: Math.sin(t * .7) > .5 ? 1 : 0, horn: Math.sin(t * .3) > .7 }));
    assert.ok([s.x, s.y, s.theta, s.heel, s.pitch, s.heave, s.motor.rig.tilt].every(Number.isFinite), JSON.stringify({ env, kit }));
    between(speed(s), 0, 45, 'knots'); between(s.heave, -1.5, 1.8, 'height');
  }
});

test('the figure keeps hands on the boom and feet on the board while sailing', () => {
  for (const [wind, off, kit] of [[4, 90, {}], [9, 110, {}], [9, 110, { foil: true }], [11, 120, { sail: 5 }]]) {
    const s = sail(board(off, sea(wind), kit), 20), c = sim.physics.configFor(s), p = Board.body(s, c), f = Board.frame(s.motor.rig);
    for (const foot of p.feet) { between(foot.y, .05, .2, 'foot on deck'); between(Math.abs(foot.z), 0, .475, 'foot inside the rail'); between(foot.x, -1.05, .3, 'foot along the board'); }
    for (const hand of p.hands) {
      // Height of the hand along the mast: that is where the boom sits.
      const up = (hand.x - c.sail.foot.x) * f.up.x + (hand.y - c.sail.foot.y) * f.up.y + hand.z * f.up.z;
      between(up, c.sail.grip - .25, c.sail.grip + .25, 'hand at the boom, ' + wind + ' m/s');
    }
    assert.ok(p.chest.z * -s.motor.lee > -.1, 'he is on the windward side');
  }
});

test('on Svær the boom in the green zone sails her well and leaves him on his feet', () => {
  for (const [wind, off, knots] of [[9, 100, 14], [9, 135, 8], [12, 135, 13]]) {
    const b = board(off, sea(wind, .3, 'hard')); let falls = 0, way = 0, n = 0;
    sail(b, 24, s => ({ throttle: lever(s) }), (s, t) => { if (s.motor.notice === 'thrown') falls++; if (t > 12) { way += speed(s); n++; } });
    assert.equal(falls, 0, `falls in ${wind} m/s at ${off} degrees`);
    assert.ok(way / n > knots, `${wind} m/s at ${off} degrees: ${way / n} knots`);
  }
});

test('hooked in, his weight hangs in a taut line, with a straight back and long arms', () => {
  const bend = (a, b, c) => { const u = [a.x - b.x, a.y - b.y, a.z - b.z], v = [c.x - b.x, c.y - b.y, c.z - b.z]; return Math.acos((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / Math.hypot(...u) / Math.hypot(...v)) / D; };
  for (const [wind, off] of [[8, 100], [11, 115]]) {
    const s = sail(board(off, sea(wind)), 20), j = s.crewJoints, m = s.motor, out = -m.lee;
    assert.ok(m.rig.hooked > .9 && m.line > .6, `the line takes ${m.line} of the pull`);
    // The hips are lower and further out than the knees, and the chest over them.
    const back = Math.atan2((j.chest.z - j.pelvis.z) * out, j.chest.y - j.pelvis.y) / D;
    // On film a sailor planing in the harness leans 33 to 50 degrees.
    between(back, 15, 52, 'degrees he leans back from upright');
    assert.ok(j.pelvis.z * out > j.feet[0].z * out + .2, 'hips well outside the feet');
    for (const i of [0, 1]) between(bend(j.shoulders[i], j.elbows[i], j.hands[i]), 105, 180, 'elbow');
    between(Math.max(...[0, 1].map(i => bend(j.hips[i], j.knees[i], j.feet[i]))), 140, 180, 'the straighter leg');
  }
  // Pumping he works with his arms, out of the hook.
  const p = sail(board(100, sea(8)), 15); assert.ok(p.motor.line > .5);
  const b = { s: p, env: sea(8), kit: {}, off: 100 }; sail(b, 1.5, { horn: true });
  assert.ok(p.motor.line < .1 && p.motor.rig.hooked < .1, 'unhooked to pump');
});

test('the harness line is as long as a forearm and never stretches', () => {
  const c = s => sim.physics.configFor(s), L = sim.board.HANG.line; between(L, .33, .40, 'metres from the hook to the boom');
  for (const [wind, off, kit] of [[8, 100, {}], [11, 60, {}], [11, 135, {}], [14, 110, { sail: 5 }], [9, 100, { foil: true }]]) {
    let most = 0, least = 9, n = 0, hung = 0, wrong = 0;
    // No two stretches of sea are alike, so he sails six of them.
    for (let place = 0; place < 6; place++) {
      const b = board(off, sea(wind, .3), kit); b.s.x = place * 370; b.s.y += place * 211;
      sail(b, 16, {}, (s, t) => { if (t < 6 || s.motor.act !== 'sail') return; n++; if (s.motor.rig.hooked < 1) return; hung++; const d = sim.board.hook(s.motor, c(s)).distance; if (d > L * 1.13 || d < L - .03) wrong++; most = Math.max(most, d); least = Math.min(least, d); });
    }
    const where = `${wind} m/s at ${off} degrees`;
    assert.ok(hung > n * .3, `he hangs in it ${hung} of ${n} steps, ${where}`);
    // The step in which he hooks in is the only one that may be a little off.
    // In a chop it goes slack or is snatched by a few centimetres, and for one step
    // in five hundred by more, as a wave throws him.
    assert.ok(wrong <= hung * .005, `${wrong} of ${hung} steps with the wrong length, ${least} to ${most}, ${where}`);
    between(most, L - .002, L * 1.2, 'longest, ' + where); assert.ok(least < L + .002, `never slack, ${least}, ${where}`);
  }
});

test('he steps across and leans into the gybe, and stays up in a strong wind', () => {
  for (const [wind, off] of [[9, 110], [11, 130], [13, -125]]) {
    const b = board(off, sea(wind, .3)), s = sail(b, 14); let most = 0, inside = 0; b.off = -off;
    sail(b, 6, {}, q => { assert.notEqual(q.motor.notice, 'thrown', `falls gybing in ${wind} m/s`); most = Math.max(most, Math.abs(q.heel) / D); inside = Math.max(inside, Math.abs(q.motor.step)); });
    between(most, 5, 35, 'most heel in the gybe'); assert.ok(inside > .8, 'his feet leave the straps for the inner rail');
    assert.ok(speed(s) > 5, 'and she keeps her way');
  }
});

test('with the sail let go he stands and waits, also in a strong wind', () => {
  for (const difficulty of ['easy', 'hard']) for (const off of [40, 140, 180]) {
    const b = board(off, sea(11, .35, difficulty)); let falls = 0;
    for (let i = 0; i < 20 / dt; i++) { sim.stepBoat(b.s, { steer: 0, trim: 0, crewPose: 2, difficulty, motor: { throttle: 0 } }, b.env, dt); if (b.s.motor.notice === 'thrown') falls++; }
    assert.equal(falls, 0, `falls at ${off} degrees on ${difficulty}`);
  }
});

/* ---- The four movements, step by step ---------------------------------------
   Tack, gybe, water start and uphaul are read off film, see the tables MOVES, RISE
   and CRAWL. Here it is held that the steps come in their order, that feet and
   hands are where they should be, and that it works time after time. */
const KITS = [{}, { foil: true }], LEVELS = ['easy', 'hard'], SIDES = [1, -1];
const name = (difficulty, kit, side) => `${difficulty}, ${kit.foil ? 'foil' : 'fin'}, ${side > 0 ? 'starboard' : 'port'} tack`;
const helm = difficulty => difficulty === 'hard' ? s => ({ throttle: lever(s) }) : {};
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
// A point of the body counted from the mast foot: along the mast, abaft it, and square to the sail.
function onRig(s, p) {
  const c = sim.physics.configFor(s), f = Board.frame(s.motor.rig), F = c.sail.foot, along = k => (p.x - F.x) * f[k].x + (p.y - F.y) * f[k].y + p.z * f[k].z;
  return { up: along('up'), aft: along('chord'), out: along('normal') };
}
const atMast = (s, hand) => { const q = onRig(s, hand); return Math.hypot(q.aft, q.out) < .09; };
const atBoom = (s, hand) => { const q = onRig(s, hand), c = sim.physics.configFor(s); return q.aft > .08 && Math.abs(q.up - c.sail.grip) < .35 && Math.abs(q.out) < .3; };
// How near hips, chest and head come to mast and cloth.
function room(s) {
  const c = sim.physics.configFor(s);
  return Math.min(...['pelvis', 'chest', 'head'].map(k => { const q = onRig(s, s.crewJoints[k]); return q.up < 0 || q.aft > c.sail.boom * .95 ? 9 : Math.hypot(Math.min(0, q.aft), q.out); }));
}
// Sails on one side, changes to the other, and keeps what happened while he moved.
function change(act, difficulty, kit, side, wind = act === 'tack' ? 6.5 : 9) {
  const from = (act === 'tack' ? 55 : 120) * side, b = board(from, sea(wind, .2, difficulty), kit); sail(b, 13, helm(difficulty)); b.off = -from;
  const frames = []; let falls = 0, over = 0;
  sail(b, 9, helm(difficulty), (s, t) => {
    if (s.motor.notice === 'thrown') falls++;
    if (s.motor.act === act) frames.push({ u: s.motor.since / s.motor.span, rig: { ...s.motor.rig }, twa: s.wind.twa, joints: JSON.parse(JSON.stringify(s.crewJoints)), room: room(s), hips: onRig(s, s.crewJoints.pelvis), mast: s.crewJoints.hands.map(h => atMast(s, h)), boom: s.crewJoints.hands.map(h => atBoom(s, h)) });
    else if (frames.length && !over) over = t;
  });
  return { b, s: b.s, frames, falls, over, foot: sim.physics.configFor(b.s).sail.foot.x };
}
const first = (frames, is) => { const i = frames.findIndex(is); return i < 0 ? 9 : frames[i].u; }, last = (frames, is) => { for (let i = frames.length - 1; i >= 0; i--) if (is(frames[i])) return frames[i].u; return -1; };
// A foot that carries him stands still, and no part of him makes a jump.
function steady(frames, where) {
  let slip = 0, hips = 0, hands = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1].joints, b = frames[i].joints; hips = Math.max(hips, apart(a.pelvis, b.pelvis) / dt);
    for (const k of [0, 1]) { hands = Math.max(hands, apart(a.hands[k], b.hands[k]) / dt); if (a.feet[k].y < .102 && b.feet[k].y < .102) slip += apart(a.feet[k], b.feet[k]); }
  }
  between(slip, 0, .10, 'metres his standing feet slide, ' + where); between(hips, .3, 5, 'fastest hips, m/s, ' + where); between(hands, .5, 7, 'fastest hand, m/s, ' + where);
}

test('the tack: rig aft, fore foot round the mast, both hands on it, and out on the new side', () => {
  for (const difficulty of LEVELS) for (const kit of KITS) for (const side of SIDES) {
    const where = name(difficulty, kit, side), { s, frames, falls, foot, over } = change('tack', difficulty, kit, side), old = Math.sign(frames[0].joints.pelvis.z);
    assert.equal(falls, 0, 'falls, ' + where); assert.ok(frames.length > 120 && over, 'he goes about, ' + where);
    const aft = first(frames, f => f.rig.rake > 20 * D), step = first(frames, f => Math.max(...f.joints.feet.map(p => p.x)) > foot + .15), both = first(frames, f => f.joints.feet.every(p => p.x > foot + .15)),
      mast = first(frames, f => f.mast[0] || f.mast[1]), held = first(frames, f => f.mast[0] && f.mast[1]), across = first(frames, f => f.joints.pelvis.z * old < 0), boom = first(frames, f => f.u > .5 && f.boom[0] && f.boom[1]);
    assert.ok(aft < .25 && step < .25, `rig ${aft} and fore foot ${step}, ${where}`);
    assert.ok(step < both && both < .55, `then the aft foot comes up beside it: ${both}, ${where}`);
    assert.ok(mast < held && held < across, `one hand on the mast ${mast}, both ${held}, before he crosses over ${across}, ${where}`);
    assert.ok(across < boom && boom < .95, `and then both on the new boom: ${boom}, ${where}`);
    // He goes round ahead of the mast, and she has her bow through the wind by then.
    const middle = frames.find(f => f.joints.pelvis.z * old < 0); between(-middle.hips.aft, .15, .6, 'metres his hips are ahead of the mast, ' + where);
    assert.ok(middle.twa * frames[0].twa < 0 || Math.abs(middle.twa) < 25 * D || Math.abs(frames[0].twa) < 25 * D, 'close to the wind, ' + where);
    between(Math.min(...frames.map(f => f.room)), .15, 1, 'nearest mast or cloth, ' + where); steady(frames, where);
    sail({ s, env: sea(6.5, .2, difficulty), kit, off: -55 * side }, 3, helm(difficulty)); assert.ok(s.crewJoints.pelvis.z * old < 0 && s.motor.act === 'sail', 'he sails on, ' + where);
  }
});

test('the gybe: out of the straps, clew first, a hand on the mast, and the sail round the nose', () => {
  for (const difficulty of LEVELS) for (const kit of KITS) for (const side of SIDES) {
    const where = name(difficulty, kit, side), { s, frames, falls, over } = change('gybe', difficulty, kit, side), sheet = f => Math.abs(f.rig.sheet) / D, was = frames[0].rig.sheet;
    assert.equal(falls, 0, 'falls, ' + where); assert.ok(frames.length > 120 && over, 'she gybes, ' + where);
    const foot = [0, 1].map(k => first(frames, f => f.joints.feet[k].y > .15)), mast = first(frames, f => f.mast[0] || f.mast[1]), clew = first(frames, f => sheet(f) > 88), nose = first(frames, f => sheet(f) > 165), boom = first(frames, f => f.u > .55 && f.boom[0] && f.boom[1]);
    assert.ok(Math.max(...foot) < .6 && Math.min(...foot) < .35 && Math.abs(foot[0] - foot[1]) > .05, `both feet step, one after the other: ${foot}, ${where}`);
    assert.ok(clew < mast && mast < nose && nose < boom && boom < .97, `clew first ${clew}, hand on the mast ${mast}, sail over the nose ${nose}, new boom ${boom}, ${where}`);
    // It swings round over the nose, never across the tail where he stands.
    for (const f of frames) if (f.u > .3 && f.u < nose) assert.ok(sheet(f) > 60, `the boom at ${sheet(f)} degrees, ${where}`);
    assert.ok(was * s.motor.rig.sheet < 0, 'the sail is on its other side, ' + where);
    between(Math.min(...frames.map(f => f.room)), .15, 1, 'nearest mast or cloth, ' + where); steady(frames, where);
    // The foil keeps her up and her way on. With the fin she slows, but not to a stop.
    between(speed(s), kit.foil ? 15 : 7, 32, 'knots afterwards, ' + where);
  }
});

// He is tipped in, to windward (back) or with the sail (over), and comes up again.
// Each way is tried on both tacks and with both boards.
function dunk(wind, difficulty, kit, side, how) {
  const b = board(90 * side, sea(wind, .2, difficulty), kit); sail(b, 10, helm(difficulty)); const m = b.s.motor; b.s.heel = (how === 'over' ? 1 : -1) * m.lee * 1.3;
  const frames = [], acts = []; let up = 0;
  sail(b, 26, helm(difficulty), (s, t) => { if (up) return; if (acts.at(-1) !== s.motor.act) acts.push(s.motor.act); if (acts.length > 1 && s.motor.act === 'sail') up = t; frames.push({ t, act: s.motor.act, u: s.motor.since / (s.motor.span || 1), rig: { ...s.motor.rig }, lee: s.motor.lee, joints: JSON.parse(JSON.stringify(s.crewJoints)), rope: s.crewJoints.haul && { ...s.crewJoints.haul }, mast: s.crewJoints.hands.map(h => atMast(s, h)), boom: s.crewJoints.hands.map(h => atBoom(s, h)), room: room(s) }); });
  return { s: b.s, m, frames: frames.filter(f => f.act === 'climb'), all: frames, acts, up };
}

test('the water start: rig to windward, aft foot up first, and the wind lifts him over his feet', () => {
  for (const difficulty of LEVELS) for (const kit of KITS) for (const side of SIDES) {
    const how = side > 0 === !kit.foil ? 'back' : 'over', where = name(difficulty, kit, side) + ', ' + how, { m, frames, acts, up } = dunk(8, difficulty, kit, side, how);
    assert.equal(acts.filter(a => a !== 'sail').join(), 'fall,swim,climb', where); assert.equal(m.start, true, 'by water start, ' + where);
    between(up, 2.5, difficulty === 'hard' ? 7.5 : 6, 'seconds, ' + where);
    // Some 15 knots and more: out of the water and on his feet in a second or two.
    between(frames.length * dt, 1, 2.2, 'seconds of the lift, ' + where);
    const a = frames[0], end = frames.at(-1), W = -a.lee;
    assert.ok(a.rig.tilt * W > 60 * D, `the mast lies to windward: ${a.rig.tilt / D}, ${where}`); assert.ok(a.joints.pelvis.y < -.2 && a.joints.pelvis.z * W > .6, 'he lies in the water under it, ' + where);
    // The feet come aboard one at a time, the aft one first.
    const aboard = [0, 1].map(k => first(frames, f => f.joints.feet[k].y > .05)), k = aboard[0] < aboard[1] ? 0 : 1;
    assert.ok(aboard[1 - k] - aboard[k] > .08, `one foot at a time: ${aboard}, ${where}`); assert.ok(end.joints.feet[k].x < end.joints.feet[1 - k].x, 'the aft one first, ' + where);
    // The rig goes up first, and pulls him after it.
    const risen = first(frames, f => Math.abs(f.rig.tilt) < 40 * D), dry = first(frames, f => f.joints.pelvis.y > .35); assert.ok(aboard[k] < risen && risen < dry, `foot ${aboard[k]}, rig ${risen}, hips ${dry}, ${where}`);
    assert.ok(frames.filter(f => f.u > .3).every(f => f.boom[0] || f.boom[1] || f.mast[0] || f.mast[1]), 'he never lets go of it, ' + where);
    assert.ok(end.joints.pelvis.z * W > 0 && end.joints.pelvis.y > .6, 'and he stands to windward, ' + where);
  }
});

test('the uphaul: up on his knees, on his feet, hand over hand, and then mast and boom', () => {
  for (const difficulty of LEVELS) for (const kit of KITS) for (const side of SIDES) {
    const how = side > 0 === !kit.foil ? 'back' : 'over', where = name(difficulty, kit, side) + ', ' + how, { m, frames, acts, up } = dunk(3.2, difficulty, kit, side, how);
    assert.equal(acts.filter(a => a !== 'sail').join(), 'fall,swim,climb', where); assert.equal(m.start, false, 'by the rope, ' + where);
    between(up, difficulty === 'hard' ? 15 : 10, difficulty === 'hard' ? 22 : 15, 'seconds, ' + where);
    const knee = f => Math.min(...f.joints.knees.map(p => p.y)), kneels = first(frames, f => f.joints.pelvis.y > .25 && knee(f) < .25), stands = first(frames, f => knee(f) > .38 && f.joints.pelvis.y > .55), rope = f => f.rope && f.joints.hands.some(h => apart(h, f.rope) < .35);
    const pulls = first(frames, f => f.rig.tilt * f.lee < 80 * D && rope(f)), half = first(frames, f => Math.abs(f.rig.tilt) < 45 * D), mast = first(frames, f => f.u > half && (f.mast[0] || f.mast[1])), boom = first(frames, f => f.u > half && f.boom[0] && f.boom[1]);
    assert.ok(kneels < stands && stands < half && half < mast && mast < boom, `kneels ${kneels}, stands ${stands}, half way ${half}, mast ${mast}, boom ${boom}, ${where}`); assert.ok(pulls < half, 'by the rope, ' + where);
    // Full of water the sail is heavy: the first half takes longer than the last.
    const lift = frames.filter(f => f.rig.tilt * f.lee < 80 * D), wet = lift.filter(f => Math.abs(f.rig.tilt) > 45 * D).length, dry = lift.filter(f => Math.abs(f.rig.tilt) < 45 * D && Math.abs(f.rig.tilt) > 14 * D).length;
    assert.ok(wet > dry, `${wet} steps to come loose and ${dry} for the rest, ${where}`); assert.ok(lift.every((f, i) => !i || f.rig.wet <= lift[i - 1].rig.wet + 1e-9), 'the water runs off it, ' + where);
    // His back is to the wind, and the sail comes up in front of him. He bends
    // forward over the middle of the board only to reach for the rope.
    assert.ok(frames.filter(f => f.u > .3).every(f => f.joints.pelvis.z * -f.lee > 0 && f.joints.chest.z * -f.lee > -.25), 'he stands to windward of it, ' + where);
    between(Math.min(...frames.filter(f => f.u > .35).map(f => f.room)), .14, 9, 'nearest mast or cloth, ' + where);
  }
});

test('running dead before the wind with the sail let go, it streams over the nose and he stands', () => {
  for (const difficulty of LEVELS) for (const y of [-13000, -9000, -15000]) {
    const env = sea(11, .35, difficulty), s = sim.createBoat('windsurfer', { x: 0, y, theta: course(180), vx: 0, vy: 0 }, env); let falls = 0, pull = 0;
    for (let i = 0; i < 20 / dt; i++) { sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, difficulty, motor: { throttle: 0 } }, env, dt); if (s.motor.notice === 'thrown') falls++; if (i > 6 / dt) pull = Math.max(pull, s.motor.pull.n); }
    assert.equal(falls, 0, `falls on ${difficulty} at ${y}`); between(pull, 0, 130, 'newtons in a sail that streams');
  }
});

test('ten tacks and ten gybes in a row, on both tacks, with fin and foil, without a fall', () => {
  for (const [act, wind, off] of [['tack', 6.5, 55], ['gybe', 9, 120]]) for (const difficulty of LEVELS) for (const kit of KITS) {
    const b = board(off, sea(wind, .25, difficulty), kit), spans = []; let falls = 0, seen = false; sail(b, 12, helm(difficulty));
    for (let i = 0; i < 10; i++) { b.off = -b.off; const side = b.s.motor.lee; seen = false; sail(b, 9, helm(difficulty), s => { if (s.motor.notice === 'thrown') falls++; if (s.motor.act === act && !seen) { seen = true; spans.push(s.motor.span); } }); assert.ok(seen && b.s.motor.lee === -side, `${act} ${i + 1}, ${name(difficulty, kit, 1)}`); }
    assert.equal(falls, 0, `falls, ${act}, ${name(difficulty, kit, 1)}`);
    assert.ok(new Set(spans.map(x => x.toFixed(4))).size > 7, 'no two take quite the same time');
  }
});

test('the same trip gives the same steps, and another screen draws the same body', () => {
  const trip = () => { const { s, frames } = change('gybe', 'hard', {}, 1); return { s, frames }; }, a = trip(), b = trip(); assert.deepEqual(a.frames, b.frames);
  for (const [act, off, to, wind] of [['tack', 55, -55, 6.5], ['gybe', 120, -120, 9]]) {
    const q = board(off, sea(wind, .2)); sail(q, 13); q.off = to; let n = 0;
    sail(q, 7, {}, s => { if (s.motor.act !== act || n++ % 20) return; const far = JSON.parse(JSON.stringify(s)); assert.deepEqual(JSON.parse(JSON.stringify(Board.body(far, sim.physics.configFor(far)).hands)), JSON.parse(JSON.stringify(Board.body(s, sim.physics.configFor(s)).hands))); });
    assert.ok(n > 100, act);
  }
});

/* The falls. What goes wrong decides how he falls, and each has its sign first.
   The times and ways are read off film: a catapult puts him in the water ahead of
   the board within .6 to 1 second, a nose dive within a second, and a lull lets
   him down to windward. */
const falling = (b, seconds, orders, wind) => {
  const seen = { signs: {}, why: null, at: 0, hands: [], hit: null, high: 0 };
  sail(b, seconds, (s, t) => { if (wind) b.env.speed = wind(t); return orders ? orders(s, t) : { throttle: lever(s) }; }, (s, t) => {
    const m = s.motor;
    if (!seen.why) for (const k of ['gust', 'nose', 'calm', 'spin', 'vent']) seen.signs[k] = Math.max(seen.signs[k] || 0, m.peril?.[k] || 0);
    if (!seen.why && m.notice === 'thrown') Object.assign(seen, { why: m.why, at: t, lee: m.lee, theta: s.theta });
    if (seen.why && m.fly) { seen.high = Math.max(seen.high, m.fly.z); if (m.fly.wet && !seen.hit) { const f = m.fly, c = Math.cos(s.theta), n = Math.sin(s.theta); seen.hit = { after: t - seen.at, ahead: f.x * c + f.y * n, lee: (f.x * n - f.y * c) * seen.lee, hard: f.hit }; } }
    if (seen.why && !seen.up && m.notice === 'aboard') seen.up = t - seen.at;
  });
  return seen;
};

const gusty = (wind, off) => [board(off, sea(wind, .2, 'hard'), { knots: 8 }), t => t < 14 ? wind : wind * 1.9];
test('a gust in the harness slings him over the nose with the rig', () => {
  for (const [wind, off] of [[9, 80], [9, 100], [10, 90], [11, 100]]) {
    const [b, gust] = gusty(wind, off), f = falling(b, 30, null, gust), where = `${wind} m/s at ${off} degrees`;
    assert.equal(f.why, 'gust', where); assert.ok(f.signs.gust > .9, 'he is pulled up before he goes'); between(f.at, 14.8, 17, 'when he goes, ' + where);
    between(f.hit.after, .5, 1.1, 'seconds to the splash'); between(f.hit.ahead, .4, 3.2, 'metres ahead of the middle of the board'); assert.ok(f.hit.lee > .1, 'and on the side the sail is on');
    if (f.at < 18) between(f.up, 3, 11.5, 'seconds until he sails again');
    // Eased in time, he stays up.
    const [again, same] = gusty(wind, off), saved = falling(again, 20, s => ({ throttle: s.motor?.peril?.gust > .1 ? .1 : lever(s) }), same); assert.equal(saved.why, null, 'eased, ' + where);
  }
});

test('a sudden lull lets him down on his back to windward, unless he leans in', () => {
  let fell = 0, saved = 0; const tries = [[9, 100], [10, 90], [10, 100], [11, 90], [9, 80], [10, 80]];
  for (const [wind, off] of tries) {
    const go = (level, orders) => falling(board(off, sea(wind, .2, level), { knots: 8 }), 20, orders, t => t < 14 ? wind : .6), f = go('hard');
    // Across the wind his own speed keeps some of it in the sail, and there he may stand it.
    if (f.why) { fell++; assert.ok(f.signs.calm > .5, `a sign at ${wind} m/s and ${off} degrees: ${f.signs.calm}`); assert.equal(f.why, 'calm'); assert.ok(f.hit.lee < -.4, `he lands ${f.hit.lee} m to leeward`); between(f.hit.after, .15, .8, 'seconds to the splash'); }
    if (f.why && !go('hard', s => ({ throttle: lever(s), bow: s.motor?.peril?.calm > .12 ? s.motor?.lee : 0 })).why) saved++;
    assert.equal(go('easy', () => ({})).why, null, 'on Let he saves himself');
  }
  assert.ok(fell >= 3, `${fell} falls of ${tries.length}`); assert.ok(saved >= fell - 1, `leaning in saves ${saved} of ${fell}`);
});

test('on Svær the feet hold the height of the foil, and too high it sucks air and drops', () => {
  const fly = (trim, seconds = 20) => { const b = board(90, sea(9, .1, 'hard'), { foil: true }); let high = 0, n = 0; const f = falling(b, seconds, (s, t) => ({ throttle: lever(s), trim: t > 10 ? trim(s, t) : 0 })); if (!f.why) sail(b, 3, s => ({ throttle: lever(s), trim: trim(s, 99) }), s => { high += s.motor.high; n++; }); return { ...f, high: high / n }; };
  const low = fly(s => s.motor.ride > .15 ? -1 : 0), mid = fly(() => 0), up = fly(s => s.motor.ride < .75 ? 1 : 0), over = fly(() => 1);
  between(low.high, .1, .35, 'metres low'); between(mid.high, .40, .60, 'metres as she is'); between(up.high, .62, .85, 'metres high');
  assert.equal(over.why, 'vent'); assert.ok(over.signs.vent > .5); assert.ok(over.hit.ahead > .5, 'the board stops, and he goes on');
  // On Let the height is held for him, whatever is asked.
  const easy = sail(board(90, sea(9, .1), { foil: true }), 20, { trim: 1 }); between(easy.motor.high, .4, .7, 'metres on Let');
});

test('the nose digs in, the board stops, and he goes on over it', () => {
  const b = board(120, sea(9, 0, 'hard')); sail(b, 15, s => ({ throttle: lever(s) }));
  const fast = speed(b.s); b.s.pitch = -.42; b.s.pitchRate = -1; b.s.heave = -.18;
  const f = falling(b, 3); assert.ok(fast > 15); assert.equal(f.why, 'nose'); between(f.hit.after, .3, 1.1, 'seconds to the splash'); assert.ok(f.hit.ahead > .6, `${f.hit.ahead} m ahead`);
  assert.ok(speed(b.s) < 4, 'the board has stopped');
});

test('a fin that lets go swings the board away from under him', () => {
  const b = board(90, sea(9, 0, 'hard')); sail(b, 12, s => ({ throttle: lever(s) }));
  // Held in its stall: on the foil and in a chop it happens by itself.
  const f = falling(b, 4, s => { s.motor.spin = 1; return { throttle: lever(s) }; }); assert.equal(f.why, 'spin'); between(f.at, 1, 2, 'seconds of warning'); assert.ok(f.hit.lee < 0, 'he lands to windward');
});

test('ten falls in a row, each on its own way, and he comes back to the board every time', () => {
  for (const kit of [{}, { foil: true }]) {
    const b = board(95, sea(9, .3, 'hard'), kit), ways = ['gust', 'nose', 'calm', 'spin', 'over', 'back', 'gust', 'nose', 'calm', 'spin']; let n = 0;
    for (const why of ways) {
      sail(b, 5, s => ({ throttle: lever(s) * .9 })); if (b.s.motor.act !== 'sail') sail(b, 12, { throttle: .3 }); sim.board.drop(b.s, b.s.motor, why);
      let last = b.s.crewJoints.head, jump = 0, far = 0, deep = 0, up = 0;
      sail(b, 12.5, { throttle: .3 }, (s, t) => {
        const j = s.crewJoints, m = s.motor, h = j.head; assert.ok(Object.values(h).every(Number.isFinite));
        // Seen from the board he moves smoothly the whole way, and stays near her.
        if (m.act !== 'sail') jump = Math.max(jump, Math.hypot(h.x - last.x, h.y - last.y, h.z - last.z) / dt); last = h; far = Math.max(far, Math.hypot(h.x, h.z)); if (!up && m.act === 'sail') up = t;
      });
      assert.ok(up, `${why}: up again`); between(up, 3, 11.6, why + ' seconds in the water'); between(jump, 0, 13, why + ' m/s, the fastest his head moves'); between(far, .5, 5, why + ' metres from the board'); n++;
    }
    assert.equal(n, 10);
  }
});

test('a gust is told well before it throws him, and Q or E pressed then saves him', () => {
  // The wind comes in over six tenths of a second. `late`: seconds from then
  // until he takes hold of the key; `key`: which way, from the side the sail is.
  const run = (wind, off, much, late, key = -1) => {
    const b = board(off, sea(wind, .2, 'hard'), { knots: 8 }); let told = null, thrown = null, lever0 = .6;
    sail(b, 22, (s, t) => ({ throttle: t < 14 && s.motor?.best != null ? lever0 = lever(s) : lever0, bow: late != null && t >= 14 + late ? key * (s.motor?.lee || 1) : 0 }),
      (s, t) => { const u = Math.max(0, Math.min(1, (t - 14) / .6)); b.env.speed = wind * (1 + (much - 1) * u * u * (3 - 2 * u)); if (told == null && t > 14 && s.motor.peril?.warn > 0) told = t - 14; if (thrown == null && s.motor.notice === 'thrown') thrown = t - 14; });
    return { told, thrown };
  };
  for (const [wind, off, much] of [[8, 90, 1.6], [9, 80, 1.9], [10, 90, 1.9], [11, 100, 1.9]]) {
    const where = `${wind} m/s x${much} at ${off} degrees`, none = run(wind, off, much, null);
    assert.ok(none.thrown != null, 'without a reaction he still goes, ' + where); between(none.thrown - none.told, .8, 2.5, 'seconds from the warning to the fall, ' + where);
    // A whole second after the gust there is still time, and so there is with
    // the other key, and 0.4 s after the warning.
    for (const [late, key] of [[1, -1], [1, 1], [none.told + .4, -1]]) assert.equal(run(wind, off, much, late, key).thrown, null, `pressed ${late.toFixed(1)} s after, ${where}`);
  }
});
