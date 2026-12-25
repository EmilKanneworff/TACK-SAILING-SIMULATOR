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

// On film a tack on a board this wide takes five to seven seconds from the first
// step to full pull (Windsurf University, "How To Tack", 1:00 to 1:07), and a carved
// gybe four to six (GetWindsurfing, "Carve Gybe Demo", 0:08 to 0:13).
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
  // He swims the rig round until the mast lies to windward, and that takes its time
  // on Svær. Then six seconds as on film ("How to water start", 1:52 to 1:58).
  assert.ok(fell > 0, 'he falls'); between(up - fell, 6, 11, 'seconds until he sails again');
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

test('pumping gets her up earlier, but the arms tire', () => {
  const at = pump => { const b = board(100, sea(6.6, .1), { knots: 0 }); let when = 99; sail(b, 30, (s, t) => ({ horn: pump && t > 5 && t < 18 }), (s, t) => { if (when === 99 && speed(s) > 12) when = t; }); return when; };
  const [without, pumped] = [at(false), at(true)];
  assert.ok(pumped < without - 1, `planing after ${pumped} s against ${without}`);
  const b = board(100, sea(5)), s = sail(b, 16, { horn: true }); between(s.motor.breath, 0, .1, 'breath after 16 seconds');
  sail(b, 14); between(s.motor.breath, .3, 1, 'after a rest');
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
    const b = board(off, sea(wind, .3), kit); let most = 0, least = 9, n = 0, hung = 0;
    sail(b, 16, {}, (s, t) => { if (t < 6 || s.motor.act !== 'sail') return; n++; if (s.motor.rig.hooked < 1) return; hung++; const d = sim.board.hook(s.motor, c(s)).distance; most = Math.max(most, d); least = Math.min(least, d); });
    const where = `${wind} m/s at ${off} degrees`;
    assert.ok(hung > n * .3, `he hangs in it ${hung} of ${n} steps, ${where}`);
    // The step in which he hooks in is the only one that may be a little off.
    // In a chop it may go slack by a few centimetres.
    between(most, L - .002, L * 1.13, 'longest, ' + where); between(least, L - .03, L + .002, 'shortest, ' + where);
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
