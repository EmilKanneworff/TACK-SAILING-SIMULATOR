'use strict';
// The Racer 32's mainsail and jib as two nets of cloth in the same air: what the
// wind does to them, what they do to the boat, and to each other.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), P = sim.physics, K = sim.cloth, D = P.DEG, dt = 1 / 60;
const c = P.configFor('dinghy');
const field = (speed, more = {}) => ({ ...P.DEFAULT_ENV, boatId: 'dinghy', difficulty: 'easy', windReferenceHeight: 2, speed,
  direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, helmHold: true, ...more });
const launch = (env, twa, trim, way = 3, more = {}) => {
  const theta = (90 - twa) * D;
  return sim.createBoat('dinghy', { x: 0, y: -13000, theta, vx: way * Math.cos(theta), vy: way * Math.sin(theta),
    sheet: P.sheetFromTrim(trim, 'dinghy'), crewPose: 2, ...more }, env);
};
const hold = (s, env, twa, seconds, watch, control = {}) => {
  const theta = (90 - twa) * D;
  for (let i = 0; i < seconds * 60; i++) {
    const off = P.wrap(theta - s.theta);
    sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), trim: 0, crewPose: 2, difficulty: 'easy', ...control }, env, dt);
    watch?.(s, i * dt, K.of(s));
  }
  return s;
};
// The same with the hull held still in her place, so only the sails can move.
const FIXED = ['x', 'y', 'vx', 'vy', 'theta', 'heel', 'heave', 'pitch', 'omega', 'heelRate', 'pitchRate', 'heaveVelocity'];
const bolted = (s, env, seconds, control, watch) => {
  const at = { ...s };
  for (let i = 0; i < seconds * 60; i++) {
    sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, difficulty: 'hard', ...control }, env, dt);
    watch?.(s, i * dt, K.of(s));
    for (const key of FIXED) s[key] = at[key];
    s.capsized = false;
  }
  return s;
};
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
const fastest = net => { let v = 0; for (let n = 0; n < K.NODES; n++) v = Math.max(v, Math.hypot(net.u[n], net.v[n], net.w[n])); return v; };

test('the old lump of force is gone: she feels her two nets and nothing else', () => {
  const env = field(7, { gusts: .3 }), s = launch(env, 50, .85);
  hold(s, env, 50, 10, (state, t, net) => {
    const { main, jib, drive, sideForce } = state.sail;
    assert.ok(Math.abs(main.drive + jib.drive - drive) < 1e-6 && Math.abs(main.sideForce + jib.sideForce - sideForce) < 1e-6);
    const pull = Math.hypot(...net.load.slice(0, 3)), front = Math.hypot(...net.jib.load.slice(0, 3));
    assert.ok(Math.abs(Math.hypot(main.drive, main.sideForce, main.vertical) - pull) < 1e-6 * (1 + pull), `mainsail after ${t} s`);
    assert.ok(Math.abs(Math.hypot(jib.drive, jib.sideForce, jib.vertical) - front) < 1e-6 * (1 + front), `jib after ${t} s`);
  });
});

test('without wind and way both sails hang and give no drive', () => {
  const env = field(0), s = launch(env, 90, .5, 0), pulls = [[], [], [], []];
  hold(s, env, 90, 20, (state, t, net) => { if (t > 10) [net.load[0], net.load[2], net.jib.load[0], net.jib.load[2]].forEach((v, i) => pulls[i].push(v)); }, { steer: 0 });
  // One newton is what a hundred grams weigh. She displaces two tonnes.
  for (const pull of pulls) assert.ok(Math.abs(mean(pull)) < 2, `${mean(pull)} N`);
  assert.ok(s.speed < .05, `speed ${s.speed}`);
});

test('double wind gives four times the pressure, with the two sails turning each other\'s air', () => {
  const env = field(4), s = launch(env, 60, .75);
  hold(s, env, 60, 6);
  const still = { ...s, rig: { ...s.rig }, omega: 0, heelRate: 0, pitchRate: 0, heaveVelocity: 0, boomRate: 0 };
  const at = v => P.aero(still, env, { vx: s.vx, vy: s.vy - v }), [one, two] = [at(4), at(8)];
  for (const key of ['main', 'jib']) assert.ok(Math.abs(two[key].sideForce / one[key].sideForce - 4) < 1e-6, key);
});

test('the pull in luffs, stay, clews, sheets and kicker is the push of the air on the cloth', () => {
  for (const [twa, trim, wind] of [[45, .9, 6], [90, .6, 8], [120, .35, 8]]) {
    const env = field(wind), s = launch(env, twa, trim), sums = [[0, 0, 0], [0, 0, 0]], push = [0, 0];let n = 0;
    hold(s, env, twa, 8);
    hold(s, env, twa, 4, (state, t, net) => {
      n++;
      [net, net.jib].forEach((sail, i) => {
        const p = sail.pins, q = sail.load, weight = [0, 0, 0], cp = Math.cos(state.pitch || 0);
        let mass = i ? 0 : .5 * sail.net.boomMass;
        for (let k = 0; k < K.HEAD; k++) if (k % K.WIDE) mass += sail.net.cloth[k];
        const g = [-9.81 * Math.sin(state.pitch || 0), -9.81 * cp * Math.cos(state.heel), 9.81 * cp * Math.sin(state.heel)];
        g.forEach((v, k) => weight[k] = v * mass);
        // The edge of the cloth that lies in the mast or on the stay gives them its push at once.
        const held = [p[0] - p[3] - p[6] - p[10], p[1] - p[4] - p[8] - p[9], p[2] - p[5] - p[7] - p[11]];
        for (let k = 0; k <= K.HEAD; k += K.WIDE) { held[0] += sail.fx[k]; held[1] += sail.fy[k]; held[2] += sail.fz[k]; }
        held.forEach((v, k) => sums[i][k] += v - weight[k] - q[k]);
        push[i] += Math.hypot(q[0], q[1], q[2]);
      });
    });
    sums.forEach((left, i) => assert.ok(Math.hypot(...left) < .01 * push[i],
      `${i ? 'jib' : 'mainsail'} at ${twa} degrees: ${(Math.hypot(...left) / n).toFixed(1)} N of ${(push[i] / n).toFixed(0)} N is unaccounted for`));
  }
});

test('neither sail makes energy: the wind pays for boat, cloth and eddies', () => {
  const rows = [];
  for (const [name, wind, twa, trim, control] of [['close-hauled', { gusts: 0, speed: 6 }, 45, .9], ['reaching in gusts', { gusts: .35, speed: 7 }, 90, .55],
    ['sheets let go', { gusts: .35, speed: 7 }, 75, .7, { sheetTarget: 0, trimFast: true }]]) {
    const env = field(wind.speed, wind), s = launch(env, twa, trim);
    hold(s, env, twa, 8);
    const net = K.of(s), books = [K.openAccount(net, K.ropes(s, c, env)), K.openAccount(net.jib, {})];let boat = 0;
    hold(s, env, twa, 7, state => {
      const q = P.axes(state.theta), { sail } = state;
      boat += (sail.drive * (state.vx * q.fx + state.vy * q.fy) + sail.sideForce * (state.vx * q.rx + state.vy * q.ry) + sail.fz * (state.heaveVelocity || 0)
        + sail.rollMoment * (state.heelRate || 0) - sail.yawMoment * (state.omega || 0) + sail.pitchMoment * (state.pitchRate || 0)) * dt;
    }, control);
    const per = key => books.reduce((a, b) => a + b[key], 0) / 7;
    rows.push({ name, wind: +(per('given') + boat / 7).toFixed(0), boat: +(boat / 7).toFixed(0), cloth: +per('cloth').toFixed(1), eddies: +per('eddies').toFixed(0), lost: +per('lost').toFixed(1) });
  }
  console.table(rows);
  for (const row of rows) {
    assert.ok(row.wind > 0 && row.eddies > 0, `${row.name}: the air loses energy`);
    assert.ok(row.lost > -.01 * row.wind, `${row.name}: nothing comes from the cloth itself`);
    assert.ok(row.boat < row.wind, `${row.name}: the boat gets less than the wind gives`);
  }
});

test('with the sheets let go the jib flogs, both sails stream, and the drive is gone', () => {
  const env = field(7), s = launch(env, 75, .7), drive = [], loose = [], leech = [], sign = [];
  hold(s, env, 75, 10, (state, t) => { if (t > 7) drive.push(state.sail.drive); });
  hold(s, env, 75, 6, (state, t, { jib }) => {
    if (t < 2.5) return;
    const n = 3 * K.WIDE + K.COLS;
    loose.push(state.sail.drive); leech.push(jib.z[n]); sign.push(Math.sign(jib.row[3 * K.FIELDS + K.FIELD.NORMAL]));
  }, { sheetTarget: 0, trimFast: true });
  assert.ok(mean(drive) > 700, `drive before ${mean(drive)}`);
  assert.ok(mean(loose) < .1 * mean(drive), `drive after ${mean(loose)} of ${mean(drive)}`);
  assert.ok(Math.max(...leech) - Math.min(...leech) > .4, `the leech sweeps ${Math.max(...leech) - Math.min(...leech)} m`);
  assert.ok(sign.includes(1) && sign.includes(-1), 'the pressure changes side');
});

// Measured flags have a mean drag of up to about .5 of their area (arXiv 2602.06237).
test('sails that are let go are dragged along the wind like flags', () => {
  for (const twa of [20, 45, 70]) {
    const env = field(9), s = launch(env, twa, 0, 0, { sheet: 0, boom: -twa * D }), fx = [], fy = [];
    bolted(s, env, 14, { sheetTarget: 0 }, (state, t) => { if (t > 5) { fx.push(state.sail.fx); fy.push(state.sail.fy); } });
    const down = -mean(fy), across = mean(fx), drag = down / (.5 * c.airDensity * 81 * c.sailArea);
    assert.ok(drag > .05 && drag < .5, `${twa} degrees: drag ${drag}`);
    assert.ok(Math.abs(across) < .4 * down, `${twa} degrees: ${across} N across the wind and ${down} N along it`);
  }
});

// The boom swings in and out a little when the luff lifts. Its sheet goes slack and
// tight again by degrees, so nothing jerks the boat.
test('a mainsail that shakes in the air from the jib does not hit the boat', () => {
  const env = field(6, { difficulty: 'hard' }), s = launch(env, 60, .7), full = [];
  hold(s, env, 60, 40, (state, t) => { if (t > 4) full.push(Math.hypot(state.sail.main.drive, state.sail.main.sideForce)); }, { gear: { vang: 0 } });
  // Hauled in at the same angle the sail pulls some 1500 N.
  assert.ok(Math.max(...full) < 1500, `${Math.max(...full)} N`);
});

// Where the line from p to q goes through the net, or nothing.
function through(net, p, q) {
  const take = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const at = n => [net.x[n], net.y[n], net.z[n]], along = take(q, p);
  for (let j = 0; j < K.ROWS - 1; j++) for (let i = 0; i < K.COLS; i++) {
    const n = j * K.WIDE + i;
    for (const [a, b, d] of [[at(n), at(n + 1), at(n + K.WIDE)], [at(n + 1), at(n + K.WIDE + 1), at(n + K.WIDE)]]) {
      const e = take(b, a), f = take(d, a), h = cross(along, f), det = dot(e, h), s = take(p, a), u = dot(s, h) / det, k = cross(s, e), v = dot(along, k) / det, r = dot(f, k) / det;
      if (u >= 0 && v >= 0 && u + v <= 1 && r >= 0 && r <= 1) return a;
    }
  }
}

test('eased off the wind the mainsail lies against the lee shroud and never goes through it', () => {
  const { deck, spreader, top, aft, out, x, follow } = K.cutOf(c).shroud;
  for (const [twa, trim, wind] of [[90, .55, 8], [105, .45, 8], [120, .35, 8], [-120, .35, 11]]) {
    const env = field(wind), s = launch(env, twa, trim), rest = [];
    hold(s, env, twa, 14);
    hold(s, env, twa, 6, (state, t, net) => {
      rest.push(Math.hypot(net.pins[10], net.pins[11]));
      // The shrouds go where the mast bends, as they are drawn.
      const side = Math.sign(state.boom), [back, over] = [net.bend[0], net.bend[2]];
      const low = [x - aft[0], deck, side * out[0]], tip = [x - back * follow[0] - aft[1], spreader, side * out[1] + over * follow[0]], high = [x - back * follow[1], top, over * follow[1]];
      for (const [name, sail] of [['mainsail', net], ['jib', net.jib]]) for (const [p, q] of [[low, tip], [tip, high]]) assert.equal(through(sail, p, q), undefined, `${name} at ${twa} degrees after ${t.toFixed(1)} s`);
    });
    // The boom is out where it was let to, and what the shroud holds counts in the pull on the boat.
    assert.ok(Math.abs(s.boom) / D > 27, s.boom / D);
    if (Math.abs(twa) === 120) assert.ok(mean(rest) > 40, mean(rest));
  }
});

test('sheeted hard in light air the jib lies on the lee spreader and never goes through it', () => {
  const { spreader, aft, out, x, follow } = K.cutOf(c).shroud;
  for (const [twa, wind] of [[40, 3], [45, 3], [60, 3], [60, 5], [-45, 3]]) {
    const env = field(wind), s = launch(env, twa, 1);
    hold(s, env, twa, 10);
    hold(s, env, twa, 6, (state, t, net) => {
      const side = Math.sign(net.jib.z[K.CLEW]) || 1, [back, over] = [net.bend[0], net.bend[2]];
      const mast = [x - back * follow[0], spreader, over * follow[0]], tip = [x - back * follow[0] - aft[1], spreader, side * out[1] + over * follow[0]];
      assert.equal(through(net.jib, mast, tip), undefined, `jib at ${twa} degrees in ${wind} m/s after ${t.toFixed(1)} s`);
    });
  }
});

test('the jib heads the mainsail, and is lifted by it', () => {
  const env = field(6), pull = (rig, gear) => {
    const s = launch(env, 45, .9), seen = { main: [], jib: [] };
    bolted(s, env, 24, { sheetTarget: s.sheet, rig, gear }, (state, t) => { if (t > 20) { seen.main.push(Math.abs(state.sail.main.sideForce)); seen.jib.push(Math.abs(state.sail.jib?.sideForce ?? 0)); } });
    return { main: mean(seen.main), jib: mean(seen.jib) };
  };
  const both = pull({}, {}), alone = pull({}, { furl: 1 });
  assert.equal(alone.jib, 0);
  assert.ok(both.main < .97 * alone.main, `mainsail ${both.main} N behind the jib and ${alone.main} N without it`);
  // How far each sail turns the air that the other meets, in degrees, plus where it adds lift.
  const s = launch(env, 45, .9);
  hold(s, env, 45, 10);
  const net = K.of(s), turned = sail => {
    const side = Math.sign(sail.pressure.reduce((a, b) => a + b, 0));
    return mean(Array.from({ length: 80 }, (_, k) => side * sail.wash[k + 8] / s.wind.aws / D));
  };
  assert.ok(turned(net) < -3 && turned(net) > -15, `the jib turns the mainsail's air ${turned(net)} degrees`);
  assert.ok(turned(net.jib) > .2 && turned(net.jib) < 6, `the mainsail turns the jib's air ${turned(net.jib)} degrees`);
});

test('she beats to windward and tacks, and the jib crosses in front of the mast', () => {
  const env = field(6), made = [];
  hold(launch(env, 45, .9), env, 45, 30, (s, t) => { if (t > 24) made.push(s.vy * 1.944); });
  assert.ok(mean(made) > 4, `made good ${mean(made)} kn`);
  // Pointed at the wind, or close to it, the sails only hold her back.
  for (const twa of [0, 4, 9]) {
    const head = launch(env, twa, 1, 2), drive = [];
    bolted(head, env, 12, { sheetTarget: 1 }, (state, t) => { if (t > 4) drive.push(state.sail.drive); });
    assert.ok(mean(drive) < 0, `${twa} degrees off the wind: ${mean(drive)} N ahead`);
  }
  for (const [wind, side] of [[5, 1], [8, -1], [11, 1]]) {
    const field2 = field(wind, { difficulty: 'hard' }), s = launch(field2, side * 45, .85), clew = [], through = [];
    hold(s, field2, side * 45, 8);
    hold(s, field2, -side * 45, 14, (state, t, { jib }) => {
      clew.push(Math.sign(jib.z[K.CLEW]));
      // Low cloth that has crossed lies in front of the mast, never through it.
      for (let j = 1; j < 6; j++) for (let i = 3; i < K.WIDE; i++) {
        const n = j * K.WIDE + i;
        if (c.mastX - jib.x[n] > .1 && c.mastX - jib.x[n] < .5 && jib.side[n] * jib.z[n] < -.12) through.push(t);
      }
    });
    assert.ok(!s.capsized && s.wind.twa * side > 0, `${wind} m/s: through the wind`);
    assert.ok(clew[0] !== clew.at(-1), `${wind} m/s: the jib came over`);
    assert.ok(through.length < 3, `${wind} m/s: cloth through the mast ${through.length} times`);
  }
});

test('reef, small jib, furling, lowering and hoisting work in a hard wind and steep waves', () => {
  const env = field(11, { gusts: .3, waveHeight: 1, chop: 1, difficulty: 'hard' }), s = launch(env, 110, .4, 4), seen = {};
  for (const [name, control, seconds] of [['whole', {}, 5], ['one reef', { rig: { reef: 1 } }, 6], ['two reefs', { rig: { reef: 2 } }, 6], ['reefs out', { rig: { reef: 0 } }, 6], ['furled', { gear: { furl: .6 } }, 6],
    ['unfurled', { gear: { furl: 0 } }, 6], ['jib down', { rig: { jibDown: true } }, 8], ['both down', { rig: { mainDown: true, jibDown: true } }, 10], ['set', { rig: { mainDown: false, jibDown: false } }, 12]]) {
    const pull = [];
    hold(s, env, 110, seconds, (state, t, net) => {
      assert.ok(net.x.every(Number.isFinite) && net.jib.x.every(Number.isFinite) && Number.isFinite(state.x + state.heel + state.sail.drive), `${name} after ${t} s`);
      assert.ok(!state.capsized, `${name}: capsized`);
      if (t > seconds - 2) pull.push(Math.hypot(state.sail.drive, state.sail.sideForce));
    }, control);
    seen[name] = { main: s.sail.main.area / c.mainArea, jib: s.sail.jib.area / c.jibArea, pull: mean(pull) };
  }
  const about = (name, main, jib) => assert.ok(Math.abs(seen[name].main - main) < .01 && Math.abs(seen[name].jib - jib) < .01, name + JSON.stringify(seen[name]));
  about('whole', 1, 1); about('one reef', .78, 1); about('two reefs', .56, 1); about('reefs out', 1, 1); about('furled', 1, .4); about('unfurled', 1, 1); about('jib down', 1, 0); about('set', 1, 1);
  assert.ok(seen['both down'].main < .05 && seen['both down'].jib === 0 && seen['both down'].pull < .1 * seen.whole.pull, JSON.stringify(seen));
});

test('a lowered sail stands in the wind but drives her nowhere', () => {
  const env = field(9), s = launch(env, 45, 0, 0, { sheet: 0 }), ahead = [];
  bolted(s, env, 18, { sheetTarget: 0, rig: { mainDown: true, jibDown: true } }, (state, t) => { if (t > 12) ahead.push(Math.hypot(state.sail.drive, state.sail.sideForce)); });
  assert.ok(mean(ahead) < 40, `${mean(ahead)} N`);
});

test('hove to the jib is held aback, and its head lies still against the mast', () => {
  for (const wind of [5, 8]) {
    const env = field(wind, { difficulty: 'hard' }), s = launch(env, 45, .8), still = [];
    hold(s, env, 45, 5);
    for (let i = 0; i < 35 * 60; i++) {
      sim.stepBoat(s, { steer: 0, trim: 0, sheetTarget: s.sheet, crewPose: 1, difficulty: 'hard', gear: { heaveTo: true } }, env, dt);
      if (i > 25 * 60) still.push(fastest(K.of(s).jib));
    }
    assert.ok(s.sail.jib.angle * s.wind.awa > 0, 'the jib is aback');
    assert.ok(mean(still) < 3, `${wind} m/s: the cloth trembles at ${mean(still)} m/s`);
  }
});

test('hard gusts and a boat that is flung over leave both nets whole', () => {
  for (const [wind, spin, way] of [[20, 5, 5], [30, -5, 0], [40, 5, -5]]) {
    const env = field(wind, { gusts: .4, difficulty: 'hard' }), s = launch(env, 90, .5, 3);
    hold(s, env, 90, 1);
    s.heelRate = spin; s.omega = way; s.heaveVelocity = 4;
    for (let i = 0; i < 8 * 60; i++) {
      sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, difficulty: 'hard' }, env, dt);
      const net = K.of(s);
      for (const [name, t, far] of [['mainsail', net, 15], ['jib', net.jib, 14]]) for (let n = 0; n < K.NODES; n += 7) {
        const away = Math.hypot(t.x[n] - t.cut.x, t.y[n] - t.cut.y, t.z[n]);
        assert.ok(away < far, `${name}, ${wind} m/s: node ${n} is ${away} m from its tack`);
      }
    }
    assert.ok([s.x, s.y, s.heel, s.sail.drive].every(Number.isFinite));
  }
});

test('in a gust the sails fill, then the sheets tighten, then she heels and gathers way', () => {
  const env = field(4), s = launch(env, 60, .85), log = [];
  hold(s, env, 60, 16);
  hold(s, env, 60, 4, (state, t, net) => {
    env.speed = 4 + 4 * Math.min(1, t / .4);
    log.push([t, Math.abs(K.rowShape(net, 6).depth), net.sheet + net.jib.sheet, Math.abs(state.heel), state.speed]);
  });
  const half = k => { const from = log[0][k], to = Math.max(...log.map(r => r[k])); return log.find(r => r[k] > from + .5 * (to - from))[0]; };
  const [filled, tight, heeled, faster] = [1, 2, 3, 4].map(half);
  console.log(`half way after: depth ${filled.toFixed(2)} s, sheets ${tight.toFixed(2)} s, heel ${heeled.toFixed(2)} s, speed ${faster.toFixed(2)} s`);
  assert.ok(filled <= tight + .05 && tight < heeled && tight < faster);
});

test('asking what another trim would give is quick, and leaves both nets alone', () => {
  const env = field(6), s = launch(env, 60, .75);
  hold(s, env, 60, 6);
  const net = K.of(s), kept = K.copy(net), before = JSON.stringify(s), twin = { ...s, rig: { ...s.rig }, omega: 0, heelRate: 0, pitchRate: 0, heaveVelocity: 0, boomRate: 0 };
  let each = Infinity;
  for (let round = 0; round < 10; round++) {
    const start = performance.now();
    for (let i = 0; i < 20; i++) { twin.sheet = P.sheetFromTrim(i / 20, c); twin.boom = Math.sign(s.boom) * P.boomLimit(twin.sheet, c); P.aero(twin, env); }
    each = Math.min(each, (performance.now() - start) / 20);
  }
  console.log(`P.aero on a copy: ${(each * 1000).toFixed(0)} microseconds`);
  assert.ok(each < 1.5, `${each} ms`);
  for (const key of ['x', 'y', 'z', 'u', 'v', 'w', 'load', 'pressure']) { assert.deepEqual(net[key], kept[key]); assert.deepEqual(net.jib[key], kept.jib[key]); }
  assert.equal(JSON.stringify(s), before);
});

test('the nets follow the state, and nothing new is sent', () => {
  const env = field(7, { gusts: .3 }), a = launch(env, 60, .7), b = launch(env, 60, .7);
  hold(a, env, 60, 5); hold(b, env, 60, 5);
  assert.deepEqual(K.of(a).x, K.of(b).x); assert.deepEqual(K.of(a).jib.x, K.of(b).jib.x);
  for (const key in a) assert.ok(!/cloth|net/i.test(key), key);
  // Without her cloth, as after a lost connection, new sails are set and fill at once.
  const bare = JSON.parse(JSON.stringify(a));
  hold(a, env, 60, 2); hold(bare, env, 60, 2);
  assert.ok(Math.hypot(a.x - bare.x, a.y - bare.y) < .4 && Math.abs(a.heel - bare.heel) < 3 * D, `${Math.hypot(a.x - bare.x, a.y - bare.y)} m and ${(a.heel - bare.heel) / D} degrees apart`);
});

test('her lee is as large as her rig, and the wind keeps its momentum in it', () => {
  const env = field(6), s = launch(env, 90, .55);
  hold(s, env, 90, 12);
  const lee = K.leeOf(s);
  const lost = (back, across, z) => {
    const x = lee.x + back * lee.ux - across * lee.uy, y = lee.y + back * lee.uy + across * lee.ux;
    const open = P.windAt(x, y, s.time, env, z), behind = P.windAt(x, y, s.time, { ...env, lee: [lee] }, z);
    return Math.hypot(open.vx - behind.vx, open.vy - behind.vy);
  };
  let sum = 0;
  for (let y = -16; y <= 16; y += .4) for (let z = .2; z < 34; z += .4) sum += 1.225 * lee.speed * lost(15, y, z) * .16;
  const pull = Math.hypot(lee.fx, lee.fy);
  assert.ok(Math.abs(sum / pull - 1) < .15, `the wake carries ${sum.toFixed(0)} N of ${pull.toFixed(0)} N`);
  const deepest = back => Math.max(...Array.from({ length: 41 }, (_, i) => lost(back, (i - 20) * .3, 5)));
  assert.ok(deepest(8) > .1 * 6 && deepest(8) > deepest(20) && deepest(20) > deepest(45), `${deepest(8)} m/s eight metres behind`);
});

test('the leech of the mainsail is drawn as one curve, without a knee at every batten', () => {
  const page = { SailingCloth: K, SailForces: {} }, end = K.ROWS - 1;
  require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../assets/sail-view.js'), 'utf8'), page);
  // Without the taller rig that is only drawn, which the next test is about.
  const view = new page.SailView({ model: { ...c, drawnRig: undefined }, V: (x, y, z) => ({ x, y, z, set(a, b, d) { this.x = a; this.y = b; this.z = d; return this; } }) });
  // Degrees that the leech turns from one row to the next, and how much more or less at the row after.
  const knees = at => {
    const step = j => { const a = at(j), b = at(j + 1), l = Math.hypot(...a.map((v, k) => b[k] - v)); return a.map((v, k) => (b[k] - v) / l); }, turn = [];
    for (let j = 1; j < end; j++) { const a = step(j - 1), b = step(j); turn.push(a.map((v, k) => (b[k] - v) / D)); }
    return Math.max(...turn.slice(1).map((v, j) => Math.hypot(...v.map((q, k) => q - turn[j][k]))));
  };
  for (const [wind, twa, trim] of [[5, 42, 1], [10, 42, .8], [8, 90, .55]]) {
    const env = field(wind), s = hold(launch(env, twa, trim), env, twa, 14), t = K.of(s), at = `${wind} m/s, ${twa} degrees`;
    const keys = ['x', 'y', 'z', 'u', 'v', 'w', 'was', 'pressure', 'pins', 'load'], before = keys.map(key => [...t[key]]);
    view.read(s, env, dt);
    assert.deepEqual(keys.map(key => [...t[key]]), before, `${at}: the drawing changed the net`);
    const leech = from => j => ['x', 'y', 'z'].map(k => from[k][j * K.WIDE + K.COLS]), net = knees(leech(t)), drawn = knees(leech(view));
    let moved = 0;
    for (let n = 0; n < K.NODES; n++) {
      const far = Math.hypot(view.x[n] - t.x[n], view.y[n] - t.y[n], view.z[n] - t.z[n]); moved = Math.max(moved, far);
      if (n % K.WIDE === 0 || n < K.WIDE || n >= end * K.WIDE) assert.equal(far, 0, `${at}: luff, foot or head moved`);
    }
    // Eleven to twelve degrees in the net and four in the drawing. Those four are bends she has:
    // the hollow between the clew and the lowest batten, and the twist right under the head.
    assert.ok(net > 9 && drawn < 5 && drawn < .4 * net, `${at}: knees of ${net.toFixed(1)} degrees are drawn as ${drawn.toFixed(1)}`);
    assert.ok(moved < .03, `${at}: drawn ${(100 * moved).toFixed(1)} cm from the net`);
    assert.deepEqual(['x', 'y', 'z'].map(k => [...view.front[k]]), ['x', 'y', 'z'].map(k => [...t.jib[k]]), `${at}: the jib needs no evening out`);
  }
});

test('the Racer is drawn with the Melges 32 rig, over the same foot and the same cloth', () => {
  const page = { SailingCloth: K, SailForces: {} };
  require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../assets/sail-view.js'), 'utf8'), page);
  const scene = model => ({ model, V: (x, y, z) => ({ x, y, z, set(a, b, d) { this.x = a; this.y = b; this.z = d; return this; } }) });
  const env = field(5), s = hold(launch(env, 90, .55), env, 90, 10);
  const views = [{ ...c, drawnRig: undefined }, c].map(model => { const view = new page.SailView(scene(model)); view.read(s, env, dt); return view; });
  // Luff of the main up the mast, its foot, and the area of the net between them.
  const of = view => {
    const at = n => [view.x[n], view.y[n], view.z[n]], gap = (a, b) => Math.hypot(...at(a).map((v, k) => v - at(b)[k]));
    const cross = (a, b, d) => { const [o, p, q] = [at(a), at(b), at(d)], u = p.map((v, k) => v - o[k]), w = q.map((v, k) => v - o[k]); return Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; };
    let area = 0;
    for (let j = 0; j < K.ROWS - 1; j++) for (let i = 0; i < K.COLS; i++) { const n = j * K.WIDE + i; area += cross(n, n + 1, n + K.WIDE) + cross(n + K.WIDE, n + 1, n + K.WIDE + 1); }
    return { luff: view.y[K.HEAD] - c.boomY, foot: gap(0, K.COLS), area };
  };
  const [physics, drawn] = views.map(of);
  assert.ok(Math.abs(drawn.luff / physics.luff - c.drawnRig.sailLuff / c.sailLuff) < .002, `${physics.luff} and ${drawn.luff} m`);
  assert.ok(Math.abs(drawn.foot - physics.foot) < .01, `${physics.foot} and ${drawn.foot} m`);
  assert.ok(Math.abs(drawn.area / physics.area - 1) < .02, `${physics.area} and ${drawn.area} m2`);
});
