'use strict';
// The tell tales against the owner's rules. First a table: point of sail, sheet
// and wind, with every state written from the rules. Then the same table sailed
// by every boat in the list, new ones too.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();
const { Guide } = require('../assets/trim-guide.js');
const T = require('../assets/tell-tales.js');

const P = sim.physics, D = P.DEG, dt = sim.fixedDt;
const boats = sim.profiles.ALL.filter(T.sailing);
const BAND = { lo: 8 * D, hi: 20 * D };

// A boat on starboard tack (wind from starboard, the sails to port) with the
// angle of attack given at the three heights.
function made(boatId, { awa, aws, alpha, luff = 0, side = -1, jibSide = side }) {
  const sail = (angle, s) => ({ angle, alpha: -s * alpha[1] * D, sections: alpha.map(a => ({ alpha: -s * a * D, luff })) });
  return { boatId, wind: { awa: awa * D, aws }, boom: side * 30 * D, sail: { main: sail(side * 30 * D, side), jib: sail(jibSide * 30 * D, jibSide) } };
}
const read = (state, kept) => T.read(P, state, {}, { main: BAND, jib: BAND }, kept);
const sailOf = (seen, name) => seen.sails.find(x => x.name === name);
const shows = sail => sail.rows.map(r => r.wind ? `${r.wind.state}/${r.lee.state}` : r.trail.state);
const three = x => [x, x, x];

// Rules: both stream = good. Windward lifts = haul. Lee lifts or hangs = ease.
// The leech streams, or is hidden when the sheet is too tight. Luffing: all
// flutter. Dead downwind: no help. Light wind: they hang.
const SHEET = {
  'too tight': { alpha: [30, 30, 30], pair: 'stream/hang', leech: 'hidden', word: -1 },
  'a little tight': { alpha: [23, 23, 23], pair: 'stream/lift', leech: 'hidden', word: -1 },
  'right': { alpha: [14, 14, 14], pair: 'stream/stream', leech: 'stream', word: 0 },
  'a little loose': { alpha: [5, 5, 5], pair: 'lift/stream', leech: 'stream', word: 1 },
  'luffing': { alpha: [0, 0, 0], luff: 1, pair: 'flog/flog', leech: 'flog', word: 1 }
};
const COURSE = { 'close hauled': 30, 'beam reach': 90, 'broad reach': 125, 'dead run': 170 };
const WIND = { 'light': 1, 'moderate': 5, 'fresh': 9 };

for (const [course, awa] of Object.entries(COURSE)) for (const [sheet, want] of Object.entries(SHEET)) for (const [wind, aws] of Object.entries(WIND)) {
  test(`rules: ${course}, sheet ${sheet}, ${wind} wind`, () => {
    for (const boatId of ['yacht', 'laser']) {
      const seen = read(made(boatId, { awa, aws, alpha: want.alpha, luff: want.luff }));
      const quiet = aws < T.LIGHT ? 'hang' : awa >= 135 ? 'none' : null;
      for (const sail of seen.sails) {
        const pair = quiet ? `${quiet}/${quiet}` : want.pair, leech = quiet ?? want.leech;
        const expected = sail.name === 'jib' ? three(pair) : seen.sails.length > 1 ? three(leech) : [...three(pair), ...three(leech)];
        assert.deepEqual(shows(sail), expected, `${boatId} ${sail.name}`);
        assert.equal(sail.word, quiet ? null : want.word, `${boatId} ${sail.name} word`);
      }
    }
  });
}

test('rules: on a beat in a fresh wind the windward yarn may dance, and the word still says it is right', () => {
  const sail = read(made('yacht', { awa: 30, aws: 9, alpha: [9, 9, 9] })).sails[0];
  assert.deepEqual(shows(sail), three('unsettled/stream'));
  assert.equal(sail.word, 0);
});

test('rules: the top may be freed or stalled alone, and the word goes by the middle', () => {
  const freed = read(made('yacht', { awa: 40, aws: 6, alpha: [15, 12, 5] }));
  assert.deepEqual(shows(sailOf(freed, 'jib')), ['stream/stream', 'stream/stream', 'lift/stream']);
  assert.equal(sailOf(freed, 'jib').word, 0);
  const edge = read(made('yacht', { awa: 40, aws: 6, alpha: [14, 15, 19] }));
  assert.deepEqual(shows(sailOf(edge, 'main')), ['stream', 'stream', 'unsettled'], 'the top one hides part of the time');
});

test('rules: a yarn and its word keep their state together just past an edge', () => {
  const kept = T.memory();
  const at = a => sailOf(read(made('yacht', { awa: 60, aws: 5, alpha: [a, a, a] }), kept), 'jib');
  for (const [alpha, state, word] of [[14, 'stream/stream', 0], [20.6, 'stream/unsettled', 0], [21.5, 'stream/lift', -1], [19.5, 'stream/lift', -1], [18.5, 'stream/unsettled', 0], [7.5, 'stream/stream', 0], [6.5, 'lift/stream', 1], [8.5, 'lift/stream', 1], [9.5, 'stream/stream', 0]]) {
    const sail = at(alpha);
    assert.deepEqual([shows(sail)[1], sail.word], [state, word], `at ${alpha} degrees`);
  }
});

test('rules: luv and læ change when the sail goes over, not when the wind does', () => {
  const kept = T.memory(), look = o => read(made('yacht', { aws: 5, alpha: [14, 14, 14], ...o }), kept);
  assert.deepEqual(look({ awa: 30 }).sails.map(s => s.windward), ['styrbord', 'styrbord']);
  // Through the eye of the wind, both sails still to port: aback, and no word.
  const through = look({ awa: -15 });
  assert.deepEqual(through.sails.map(s => [s.windward, s.aback, s.word]), [['styrbord', true, null], ['styrbord', true, null]]);
  // The mainsail is over, the headsail not yet.
  const half = look({ awa: -30, side: 1, jibSide: -1 });
  assert.deepEqual(half.sails.map(s => [s.name, s.windward, s.aback]), [['jib', 'styrbord', true], ['main', 'bagbord', false]]);
  assert.deepEqual(look({ awa: -35, side: 1 }).sails.map(s => s.windward), ['bagbord', 'bagbord']);
});

test('rules: by the lee on a run nothing changes side until the boom goes', () => {
  const kept = T.memory(), look = o => read(made('laser', { aws: 5, alpha: [50, 50, 50], ...o }), kept).sails[0];
  assert.equal(look({ awa: 172 }).windward, 'styrbord');
  assert.deepEqual([look({ awa: -172 }).windward, look({ awa: -172 }).aback], ['styrbord', false]);
  assert.equal(look({ awa: -172, side: 1 }).windward, 'bagbord');
});

// ---- Every sailing boat, with the game's own physics ----
function sailing(id, twa, speed = 6) {
  const env = { ...P.DEFAULT_ENV, boatId: id, speed, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy', autoRecovery: false, helmHold: true };
  let theta = (90 - twa) * D;
  const s = sim.createBoat(id, { x: 0, y: -13000, theta, vx: 0, vy: 0, sheet: .5 }, env), c = P.configFor(s), kept = T.memory();
  const step = trim => {
    const sheet = trim == null ? s.sheet : P.sheetFromTrim(trim, c); s.sheet = sheet;
    sim.stepBoat(s, { steer: 0, trim: 0, sheetTarget: sheet, difficulty: 'easy' }, env, dt);
    s.theta = theta; s.omega = 0;
  };
  const hold = (trim, seconds) => { for (let i = 0; i < seconds / dt; i++) step(trim); };
  const guides = {};
  const look = () => {
    const bands = {}, ranges = {};
    for (const name of c.jibArea ? ['main', 'jib'] : ['main']) {
      const g = guides[name] = new Guide(P); for (let i = 0; i < 300; i++) g.step(s, env, name);
      bands[name] = g.band(); ranges[name] = g.range;
    }
    return { seen: T.read(P, s, env, bands, kept), ranges };
  };
  return { s, c, env, kept, step, hold, look, turn: (to, rate, seconds, each) => {
    const end = (90 - to) * D;
    for (let i = 0; i < seconds / dt; i++) { theta += P.clamp(P.wrap(end - theta), -rate * dt, rate * dt); step(null); each?.(); }
  } };
}
// What the middle yarns show, worked out here from the states alone.
function fromYarns(seen, sail) {
  if (seen.quiet || sail.aback) return null;
  const mid = sail.rows.find(r => r.id === 'mid'), one = mid.wind ?? mid.trail;
  if (one.state === 'flog') return Math.abs(seen.awa) < 20 * D ? null : 1;
  if (mid.wind) return mid.wind.state === 'lift' ? 1 : ['lift', 'hang'].includes(mid.lee.state) ? -1 : 0;
  return mid.trail.state === 'hidden' ? -1 : sail.front ? 1 : 0;
}

for (const c of boats) for (const [course, twa] of [['close hauled', 45], ['beam reach', 90], ['dead run', 175]]) {
  test(`${c.id}: ${course}, sheet right, tight and loose, light and moderate wind`, () => {
    for (const speed of [1, 6, 10]) {
      const boat = sailing(c.id, twa, speed);
      boat.hold(.5, 6);
      if (!c.sailboard) for (let i = 0; i < 3; i++) boat.hold(boat.look().ranges.main?.best ?? .5, 4);
      for (const sheet of ['right', 'tight', 'loose']) {
        boat.hold(sheet === 'tight' ? 1 : sheet === 'loose' ? 0 : null, 5);
        const { seen, ranges } = boat.look(), at = `${speed} m/s, ${sheet}`;
        for (const sail of seen.sails) {
          assert.equal(sail.word, fromYarns(seen, sail), `${at}: ${sail.name} word ${sail.word} against ${shows(sail)}`);
          const all = shows(sail).flatMap(x => x.split('/'));
          if (seen.quiet === 'over') assert.ok(all.every(x => x === 'over'), `${at}: capsized shows ${all}`);
          else if (seen.aws < T.LIGHT) assert.ok(all.every(x => x === 'hang'), `${at}: light wind shows ${all}`);
          else if (seen.quiet === 'none') assert.ok(all.every(x => x === 'none'), `${at}: a run shows ${all}`);
          // The sheet moves both sails, so the headsail is judged with the mainsail's sheet.
          if (sail.word == null || sail.name !== 'main' || c.sailboard || !ranges.main) continue;
          const trim = P.trimFromSheet(boat.s.sheet, boat.c);
          if (sheet === 'tight') assert.notEqual(sail.word, 1, `${at}: told to haul a sheet that is right in`);
          if (sheet === 'loose') assert.notEqual(sail.word, -1, `${at}: told to ease a sheet that is right out`);
          if (sail.word === -1) assert.ok(trim > ranges.main.to - .08, `${at}: eases at ${trim}, good ${ranges.main.from}-${ranges.main.to}`);
          if (sail.word === 1) assert.ok(trim < ranges.main.from + .08, `${at}: hauls at ${trim}, good ${ranges.main.from}-${ranges.main.to}`);
        }
        if (twa === 90 && speed === 6 && !c.sailboard && c.kind !== 'foiler' && sheet !== 'right') {
          assert.equal(sailOf(seen, 'main').word, sheet === 'tight' ? -1 : 1, `${at}: ${shows(sailOf(seen, 'main'))}`);
        }
      }
    }
  });
}

for (const c of boats) {
  test(`${c.id}: in a tack and a gybe each sail's luv and læ follow the sail`, () => {
    // The gybe is taken far enough round that the boom must come over.
    for (const [from, to] of [[50, -50], [150, -140]]) {
      const boat = sailing(c.id, from); boat.hold(.6, 6);
      const before = T.read(P, boat.s, boat.env, {}, boat.kept);
      assert.deepEqual(before.sails.map(x => x.name), c.jibArea && !c.sailboard ? ['jib', 'main'] : ['main']);
      let n = 0;
      boat.turn(to, .7, 14, () => {
        if (n++ % 6) return;
        for (const sail of T.read(P, boat.s, boat.env, {}, boat.kept).sails) {
          const angle = c.sailboard ? boat.s.motor.lee : sail.name === 'jib' ? boat.s.sail.jib.angle : boat.s.boom;
          if (c.sailboard || Math.abs(angle) > 2 * D) assert.equal(sail.side, Math.sign(angle), `${sail.name} at ${from} to ${to}`);
          for (const r of sail.rows) assert.ok(Number.isFinite(r.alpha) && Number.isFinite(r.flog));
        }
      });
      const after = T.read(P, boat.s, boat.env, {}, boat.kept);
      // A foiler carries her apparent wind so far forward that her boom may stay over
      // through a gybe. Then the sides stay too, and the sail is shown as aback.
      if (c.kind === 'foiler' && to === -140 && boat.s.boom * before.sails[0].side > 0) continue;
      assert.deepEqual(after.sails.map(x => x.windward), before.sails.map(x => x.windward === 'bagbord' ? 'styrbord' : 'bagbord'), `${from} to ${to}`);
    }
  });
}

test('rules: when the heel asks to ease, not the yarns, the message says the boat heels', () => {
  const seen = read(made('yacht', { awa: 50, aws: 8, alpha: [14, 14, 14] }));
  assert.deepEqual(shows(sailOf(seen, 'jib')), three('stream/stream'));
  assert.equal(T.say(seen, 'main'), 0);
  assert.equal(T.advice(seen, 'main', -1, { heeled: true }), 'Båden krænger · slæk lidt');
  // The yarns themselves ask to ease: then it is said as theirs.
  const tight = read(made('yacht', { awa: 50, aws: 8, alpha: [30, 30, 30] }));
  assert.equal(T.advice(tight, 'main', -1, {}), 'Storsejl: slæk, eller luv');
});

test('rules: a boat on her side gives no word', () => {
  const seen = read({ ...made('laser', { awa: 90, aws: 8, alpha: [30, 30, 30] }), capsized: true });
  assert.equal(T.say(seen, 'main'), null);
  assert.deepEqual(shows(seen.sails[0]), [...three('over/over'), ...three('over')]);
});

test('a motor boat has no tell tales', () => {
  assert.equal(T.sailing(sim.profiles.ALL.find(c => c.kind === 'motor' && !c.sailboard)), false);
});
