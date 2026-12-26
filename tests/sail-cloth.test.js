'use strict';
// The Laser's sail as cloth: what the wind does to it, what it does to the boat,
// and an account of where the energy goes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), P = sim.physics, K = sim.cloth, D = P.DEG, dt = 1 / 60;
const c = P.configFor('laser');
const field = (speed, more = {}) => ({ ...P.DEFAULT_ENV, boatId: 'laser', difficulty: 'easy', windReferenceHeight: 2, speed,
  direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, helmHold: true, ...more });
const launch = (env, twa, trim, way = 2, more = {}) => {
  const theta = (90 - twa) * D;
  return sim.createBoat('laser', { x: 0, y: -13000, theta, vx: way * Math.cos(theta), vy: way * Math.sin(theta),
    sheet: P.sheetFromTrim(trim, 'laser'), crewPose: 2, ...more }, env);
};
// A calm hand on the tiller that holds the course.
const hold = (s, env, twa, seconds, watch, control = {}) => {
  const theta = (90 - twa) * D;
  for (let i = 0; i < seconds * 60; i++) {
    const off = P.wrap(theta - s.theta);
    sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), trim: 0, crewPose: 2, difficulty: 'easy', ...control }, env, dt);
    watch?.(s, i * dt, K.of(s));
  }
  return s;
};
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;

test('without wind and way the sail hangs and gives no drive', () => {
  const env = field(0), s = launch(env, 90, .5, 0), pulls = [];
  hold(s, env, 90, 14, (state, t, net) => { if (t > 8) pulls.push([net.load[0], net.load[2]]); }, { steer: 0 });
  assert.ok(Math.abs(mean(pulls.map(p => p[0]))) < .5, `drive ${mean(pulls.map(p => p[0]))} N`);
  assert.ok(Math.abs(mean(pulls.map(p => p[1]))) < .5, `side ${mean(pulls.map(p => p[1]))} N`);
  assert.ok(s.speed < .05, `speed ${s.speed}`);
  const push = mean(Array.from(K.of(s).pressure, Math.abs));
  assert.ok(push < .5, `pressure ${push} Pa`);
});

test('a released sheet lets the sail flutter, and the drive falls away', () => {
  const env = field(7), s = launch(env, 75, .7), drive = [], loose = [], leech = [], sign = [];
  hold(s, env, 75, 8, (state, t) => { if (t > 6) drive.push(state.sail.drive); });
  hold(s, env, 75, 5, (state, t, net) => {
    if (t < 1.5) return;
    const n = 5 * K.WIDE + K.COLS, l = 5 * K.WIDE, x = net.x[n] - net.x[l], z = net.z[n] - net.z[l];
    loose.push(state.sail.drive); leech.push(x * Math.sin(net.boom) + z * Math.cos(net.boom)); sign.push(Math.sign(net.row[5 * K.FIELDS + K.FIELD.NORMAL]));
  }, { sheetTarget: P.sheetFromTrim(0, 'laser'), trimFast: true });
  assert.ok(mean(drive) > 80, `drive before ${mean(drive)}`);
  assert.ok(mean(loose) < .25 * mean(drive), `drive after ${mean(loose)} of ${mean(drive)}`);
  assert.ok(Math.max(...leech) - Math.min(...leech) > .25, `the leech sweeps ${Math.max(...leech) - Math.min(...leech)} m`);
  assert.ok(sign.includes(1) && sign.includes(-1), 'the pressure changes side');
});

// A flag streams with the wind and is dragged along it. So must a sail with its
// sheet let go: it may not push her up to windward. Measured flags have a mean drag
// of up to about .5 of their area (arXiv 2602.06237); a slack one lies near .1.
test('a sail that is let go drags her downwind like a flag and does not hold her up', () => {
  for (const [twa, heel] of [[15, 0], [30, 0], [30, 20], [60, 0]]) {
    const env = field(10), s = launch(env, twa, 0, 0, { sheet: 0, boom: -twa * D, heel: -heel * D });
    const held = { x: s.x, y: s.y, theta: s.theta, vx: 0, vy: 0, heel: -heel * D, pitch: 0, heave: s.heave, omega: 0, heelRate: 0, pitchRate: 0, heaveVelocity: 0, capsized: false };
    const fx = [], fy = [], roll = [];
    for (let i = 0; i < 900; i++) {
      sim.stepBoat(s, { steer: 0, trim: 0, sheetTarget: 0, crewPose: 1, difficulty: 'easy' }, env, dt);
      if (i > 240) { fx.push(s.sail.fx); fy.push(s.sail.fy); roll.push(s.sail.rollMoment); }
      Object.assign(s, held);
    }
    // The wind comes from north, so it blows towards -y.
    const down = -mean(fy), across = mean(fx), drag = down / (.5 * c.airDensity * 100 * c.sailArea);
    assert.ok(drag > .05 && drag < .5, `${twa} degrees, heeled ${heel}: drag ${drag}`);
    assert.ok(Math.abs(across) < .35 * down, `${twa} degrees, heeled ${heel}: ${across} N across the wind and ${down} N along it`);
    // She lies with the wind on her port side: positive turns her over to starboard.
    if (twa >= 30) assert.ok(mean(roll) > 0, `${twa} degrees, heeled ${heel}: ${mean(roll)} Nm`);
  }
});

// Wind that runs along the mast gives no push. So a heeled sail meets the wind at
// a smaller angle, and loses its push faster than the cosine of the heel.
test('a sail loses its push as she heels, for the wind along the mast does nothing', () => {
  const env = field(10, { difficulty: 'hard' }), push = heel => {
    const s = launch(env, 90, .35, 2, { heel: heel * D }), at = { ...s }, roll = [], sheet = s.sheet;
    for (let i = 0; i < 420; i++) {
      sim.stepBoat(s, { steer: 0, trim: 0, sheetTarget: sheet, crewPose: 2, difficulty: 'hard' }, env, dt);
      if (i > 180) roll.push(Math.abs(s.sail.rollMoment));
      for (const key of ['x', 'y', 'vx', 'vy', 'theta', 'heel', 'heave', 'pitch', 'omega', 'heelRate', 'pitchRate', 'heaveVelocity']) s[key] = at[key];
      s.capsized = false;
    }
    return mean(roll);
  };
  const upright = push(0), over = push(40);
  assert.ok(over > .4 * upright && over < .7 * upright, `${over} Nm at 40 degrees of heel and ${upright} upright`);
});

// The mast stands in a step that leans aft. From the top of the lower mast, 2.865 m
// from its foot, to the aft deck five boats measured 3.80 to 3.86 m (Rooster's tuning guide).
test('the mast leans aft, and carries the push of the sail with it', () => {
  const { net } = K.make(c, 1), lean = Math.atan(net.slope), foot = { x: c.mastX, y: -.05 }, deck = { x: -1.97, y: .20 };
  const tape = Math.hypot(foot.x - 2.865 * Math.sin(lean) - deck.x, foot.y + 2.865 * Math.cos(lean) - deck.y);
  assert.ok(tape > 3.795 && tape < 3.86, `${tape} m from the lower mast to the aft deck`);
  let leech = 0;for (let j = 0; j < K.ROWS; j++) leech += net.column[j * K.WIDE + K.COLS];
  assert.ok(Math.abs(leech - 5.57) < .07, `the leech is cut ${leech} m long, the class's is 5.57`);
  // Day (2017) puts a Laser's push .90 m behind the luff, and more for the mast's lean.
  // Our cloth carries its push further forward in the sail, some .7 m from the luff.
  const env = field(8), s = launch(env, 45, .95);
  let push = 0, arm = 0;
  hold(s, env, 45, 8, (_, t, sail) => {
    if (t < 4) return;
    for (let j = 1; j < K.ROWS - 1; j++) for (let k = 0; k < K.COLS; k++) {
      const n = j * K.WIDE + k, p = sail.pressure[j * K.COLS + k] * Math.hypot(sail.x[n + 1] - sail.x[n], sail.z[n + 1] - sail.z[n]);
      push += p; arm += p * (c.mastX - .5 * (sail.x[n] + sail.x[n + 1]));
    }
  });
  assert.ok(arm / push > .82 && arm / push < 1.3, `the push lies ${arm / push} m behind the mast's foot`);
});

// What the picture draws finer than the net has to come from the net.
test('narrow folds are told by the slackness and speed of the cloth, and stand when it stands', () => {
  const page = { SailingCloth: K, SailForces: {} };
  require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../assets/sail-view.js'), 'utf8'), page);
  const view = new page.SailView({ model: sim.profiles.get('laser'), V: (x, y, z) => ({ x, y, z }) }), env = field(7), s = launch(env, 75, .7);
  const look = () => { view.read(s, env, dt); view.foldsOf(s.wind.aws, dt); };
  hold(s, env, 75, 8, look);
  assert.ok(view.slack < .15 && view.beat < .3, `drawing: slack ${view.slack}, beat ${view.beat}`);
  let slack = 0, beat = 0, far = 0, last = view.run;
  hold(s, env, 75, 6, (_, t) => {
    look();
    if (t > 2) { slack += view.slack / 240; beat += view.beat / 240; const step = view.run - last; if (step >= 0) far += step / 4; }
    last = view.run;
  }, { sheetTarget: P.sheetFromTrim(0, 'laser'), trimFast: true });
  assert.ok(slack > .7 && beat > .4, `let go: slack ${slack}, beat ${beat}`);
  // The cloth that is left over lies aft, where the taut leech pulls the sail in.
  const steep = [...view.steep], text = `slope from luff to leech ${steep.map(v => v.toFixed(2))}`;
  assert.ok(Math.max(...steep.slice(0, 4)) < .06 && steep[8] > .2 && steep[8] < .5, text);
  for (let i = 6; i <= 8; i++) assert.ok(steep[i] > steep[i - 1], text);
  assert.ok(far > 1 && far < 7, `the folds run aft at ${far} m a second in 7 m/s of wind`);
  for (const line of [view.net.u, view.net.v, view.net.w]) line.fill(0);
  const stood = view.run;
  for (let i = 0; i < 60; i++) { view.read(s, env, dt); view.foldsOf(s.wind.aws, dt); }
  assert.equal(view.run, stood);
  assert.ok(view.slack < .02 && view.beat < .02);
  // In light wind the same leech stands in creases: too much cloth, and no beat.
  const light = field(2.5), calm = launch(light, 60, .8);
  hold(calm, light, 60, 8, () => { view.read(calm, light, dt); view.foldsOf(calm.wind.aws, dt); });
  assert.ok(view.steep[8] > .2 && Math.max(...view.steep.slice(0, 4)) < .06 && view.slack * view.beat < .02,
    `light wind: slope ${[...view.steep].map(v => v.toFixed(2))}, slack ${view.slack}, beat ${view.beat}`);
});

test('twice the wind gives four times the pressure at the same shape and angle', () => {
  const env = field(5), s = launch(env, 60, .75);
  hold(s, env, 60, 5);
  const net = K.copy(K.of(s)), air = { x: new Float64Array(K.ROWS), y: new Float64Array(K.ROWS), z: new Float64Array(K.ROWS), scale: new Float64Array(K.ROWS).fill(1) };
  const pressure = speed => { air.x.fill(-speed * Math.cos(.6)); air.z.fill(speed * Math.sin(.6)); K.blow(net, air, 0); return Float64Array.from(net.pressure); };
  const one = pressure(4), two = pressure(8);
  one.forEach((p, i) => assert.ok(Math.abs(two[i] - 4 * p) < 1e-9 * Math.max(1, Math.abs(p))));
  assert.ok(Math.max(...one.map(Math.abs)) > 5);
  // The same through the call the trim guide uses.
  const still = { ...s, rig: { ...s.rig }, omega: 0, heelRate: 0, pitchRate: 0, heaveVelocity: 0, boomRate: 0 };
  const at = v => P.aero(still, env, { vx: s.vx, vy: s.vy - v });
  assert.ok(Math.abs(at(8).drive / at(4).drive - 4) < 1e-6);
});

test('the push of the air equals the pull in all fastenings, once weight and the cloth\'s own motion are counted', () => {
  const env = field(8), s = launch(env, 60, .7);
  hold(s, env, 60, 4);
  const net = K.copy(K.of(s)), line = K.ropes(s, c, env), air = K.meet(net, s, c, env);
  const before = new Float64Array(6), after = new Float64Array(6), h = dt / 8;
  let worst = 0, most = 0;
  const slip = [0, 0, 0];
  for (let i = 0; i < 180; i++) {
    const push = [0, 0, 0];
    K.momentum(net, before, false); net.pins.fill(0);
    for (let k = 0; k < 8; k++) {
      K.advance(net, air, line, h);
      for (let n = 0; n < K.HEAD; n++) if (n % K.WIDE) {
        const mass = net.net.cloth[n] + (n === K.CLEW ? net.net.boomMass * .5 : 0);
        push[0] += (net.fx[n] + mass * line.gx) * h; push[1] += (net.fy[n] + mass * line.gy) * h; push[2] += (net.fz[n] + mass * line.gz) * h;
      }
    }
    K.momentum(net, after, false);
    const p = Array.from(net.pins, v => v / h);
    const left = [push[0] - p[0] + p[3] + p[6] - after[0] + before[0], push[1] - p[1] + p[4] + p[8] + p[9] - after[1] + before[1],
      push[2] - p[2] + p[5] + p[7] - after[2] + before[2]];
    left.forEach((v, k) => slip[k] += v / dt / 180);
    worst = Math.max(worst, Math.hypot(...left) / dt); most = Math.max(most, Math.hypot(...push) / dt);
  }
  assert.ok(most > 150, `push ${most} N`);
  // Friction in the gooseneck and the filter in time move a little from one step
  // to the next. Over the whole stretch nothing may be missing.
  assert.ok(worst < .035 * most, `${worst.toFixed(2)} N of ${most.toFixed(0)} N is unaccounted for in one step`);
  assert.ok(Math.hypot(...slip) < .005 * most, `${Math.hypot(...slip).toFixed(2)} N of ${most.toFixed(0)} N is unaccounted for`);
});

// Energy per second, in watts, over a stretch of sailing. The wind gives force
// times wind. The boat takes force times her own motion, the cloth what moves
// it, and what is left stays in the air as eddies.
function account(name, s, env, twa, seconds, control) {
  const net = K.prepare(s, c), book = K.openAccount(net, K.ropes(s, c, env));
  let boat = 0;
  hold(s, env, twa, seconds, (state, t, cloth) => {
    const q = P.axes(state.theta), f = state.vx * q.fx + state.vy * q.fy, r = state.vx * q.rx + state.vy * q.ry, { sail } = state;
    boat += (sail.drive * f + sail.sideForce * r + sail.fz * (state.heaveVelocity || 0) + sail.rollMoment * (state.heelRate || 0)
      + sail.yawMoment * -(state.omega || 0) + sail.pitchMoment * (state.pitchRate || 0)) * dt;
  }, control);
  const per = v => +(v / book.time).toFixed(2);
  return { name, wind: per(book.given + boat), boat: per(boat), cloth: per(book.cloth), eddies: per(book.eddies), 'lost in cloth and ropes': per(book.lost),
    weight: per(book.weight), stored: per(book.stored - book.start) };
}
test('the sail never makes energy: the wind pays for boat, cloth and eddies', () => {
  const rows = [], close = field(6), gusty = field(7, { gusts: .35 });
  rows.push(account('close-hauled', hold(launch(close, 45, .9), close, 45, 6), close, 45, 8));
  rows.push(account('reaching in gusts', hold(launch(gusty, 90, .42), gusty, 90, 6), gusty, 90, 8));
  rows.push(account('sheet let go', hold(launch(gusty, 75, .7), gusty, 75, 6), gusty, 75, 6, { sheetTarget: 0, trimFast: true }));
  console.table(rows);
  for (const row of rows) {
    assert.ok(row.wind > 0 && row.eddies > 0, `${row.name}: the air loses energy`);
    assert.ok(row['lost in cloth and ropes'] > -.01 * row.wind, `${row.name}: nothing comes from the cloth itself`);
    assert.ok(row.boat < row.wind, `${row.name}: the boat gets less than the wind gives`);
  }
  // Without air a moving sail only comes to rest. The boom takes its time: its end may
  // rise as it swings out from the leaning mast, so the pull in the leech walks it out.
  const s = hold(launch(close, 90, .42), close, 90, 5);
  const net = K.copy(K.of(s)), line = { ...K.ropes(s, c, close), gx: 0, gy: 0, gz: 0 }, none = new Float64Array(K.ROWS);
  const air = { x: none, y: none, z: none, scale: new Float64Array(K.ROWS).fill(1) };
  const start = K.energy(net, line).total, moving = [];
  for (let i = 0; i < 14; i++) {
    let most = 0;
    for (let k = 0; k < 30; k++) { K.step(net, air, line, dt); most = Math.max(most, K.energy(net, line).moving); }
    moving.push(most);
  }
  assert.ok(Math.max(...moving) < start, `the cloth moves with ${Math.max(...moving)} J, and ${start} J were stored`);
  assert.ok(moving.at(-1) < .02 * start && moving.at(-1) < moving[0], `after seven seconds ${moving.at(-1)} J still move`);
});

test('she beats to windward but cannot sail straight into the wind', () => {
  const env = field(6), made = [];
  hold(launch(env, 45, .9), env, 45, 30, (s, t) => { if (t > 24) made.push(s.vy * 1.944); });
  assert.ok(mean(made) > 3, `made good ${mean(made)} kn`);
  const s = launch(env, 4, 1, 2), drive = [];
  hold(s, env, 4, 12, (state, t) => { if (t > 2) drive.push(state.sail.drive); });
  assert.ok(mean(drive) < 0, `drive head to wind ${mean(drive)} N`);
  assert.ok(s.vy < .3, `still making ${s.vy} m/s to windward`);
});

test('hard gusts and long steps leave the net whole', () => {
  const s = launch(field(6), 90, .5), env = field(6), line = K.ropes(s, c, env);
  for (const step of [1 / 60, 1 / 30, 1 / 12]) {
    const net = K.follow(null, s, env, 0, true), air = { x: new Float64Array(K.ROWS), y: new Float64Array(K.ROWS), z: new Float64Array(K.ROWS), scale: new Float64Array(K.ROWS).fill(1) };
    let fastest = 0;
    for (let i = 0; i * step < 12; i++) {
      const wind = Math.floor(i * step / 1.5) % 2 ? 26 : 3, from = i * step % 6 < 3 ? 80 * D : -70 * D;
      air.x.fill(-wind * Math.cos(from)); air.z.fill(wind * Math.sin(from));
      K.step(net, air, line, step);
      for (let n = 0; n < K.NODES; n++) fastest = Math.max(fastest, Math.hypot(net.u[n], net.v[n], net.w[n]));
    }
    for (const key of ['x', 'y', 'z', 'u', 'v', 'w', 'load']) assert.ok(net[key].every(Number.isFinite), `${key} at ${step} s`);
    for (let n = 0; n < K.NODES; n++) {
      const away = Math.hypot(net.x[n] - c.mastX, net.y[n] - c.boomY, net.z[n]);
      assert.ok(away < 5.9, `node ${n} is ${away} m from the gooseneck`);
    }
    assert.ok(fastest < 60, `the cloth reached ${fastest} m/s`);
  }
});

// A righted boat gets her boom on the other side at once. Swung there with its
// old curve the sail was thrown about, and once in a while the net flew apart.
test('a sail that is thrown over or jerked out of shape comes to rest again', () => {
  for (const [speed, side] of [[9, 1], [10.7, 1], [12, -1], [14, 1]]) {
    const env = field(speed), s = hold(launch(env, side * 70, .1, 0), env, side * 70, 2), pull = [];
    s.boom = -s.boom;
    s.boomRate = 0;
    hold(s, env, side * 70, 2, (_, t, net) => {
      let fastest = 0;
      for (let n = 0; n < K.NODES; n++) fastest = Math.max(fastest, Math.hypot(net.u[n], net.v[n], net.w[n]));
      assert.ok(fastest < 45, `the cloth reached ${fastest} m/s in ${speed} m/s`);
      pull.push(Math.hypot(s.sail.drive, s.sail.sideForce));
    });
    assert.ok(pull.every(Number.isFinite) && Math.max(...pull) < 15 * speed * speed, `${Math.max(...pull)} N in ${speed} m/s`);
  }
  // One corner of the head jerked half a metre in one small step.
  const env = field(8), s = hold(launch(env, 90, .5), env, 90, 1), net = K.of(s), line = K.ropes(s, c, env), air = K.meet(net, s, c, env);
  for (const n of [102, 104, 105]) for (const far of [.3, .6, 1.2]) {
    const jerked = K.copy(net);
    jerked.x[n] -= far; jerked.z[n] += far;
    for (let i = 0; i < 60; i++) K.step(jerked, air, line, dt);
    for (let k = 0; k < K.NODES; k++) assert.ok(Math.hypot(jerked.x[k] - net.x[k], jerked.y[k] - net.y[k], jerked.z[k] - net.z[k]) < 1, `node ${k} after ${far} m at ${n}`);
  }
});

test('a sail can be reefed, struck and set again in a hard wind and steep waves', () => {
  const env = field(11, { gusts: .3, waveHeight: 1, chop: 1, difficulty: 'hard' }), s = launch(env, 120, .3, 3), seen = {};
  for (const [name, rig, seconds] of [['whole', {}, 4], ['reefed', { reef: 2 }, 5], ['struck', { reef: 0, mainDown: true }, 9], ['set', { mainDown: false }, 9]]) {
    const pull = [];
    hold(s, env, 120, seconds, (state, t, net) => {
      assert.ok(net.x.every(Number.isFinite) && Number.isFinite(state.x + state.heel + state.sail.drive), `${name} after ${t} s`);
      if (t > seconds - 1) pull.push(Math.hypot(state.sail.drive, state.sail.sideForce));
    }, { rig });
    seen[name] = { area: s.sail.main.area, pull: mean(pull) };
  }
  assert.ok(Math.abs(seen.reefed.area / seen.whole.area - .68) < .001 && Math.abs(seen.set.area - seen.whole.area) < .001, JSON.stringify(seen));
  assert.ok(seen.struck.area < .07 * seen.whole.area && seen.struck.pull < .3 * seen.whole.pull, JSON.stringify(seen));
});

test('in a gust the sail fills, then the sheet tightens, then she heels and gathers way', () => {
  const env = field(4), s = launch(env, 60, .75), log = [];
  hold(s, env, 60, 12);
  hold(s, env, 60, 3, (state, t, net) => {
    env.speed = 4 + 4 * Math.min(1, t / .4);
    log.push([t, Math.abs(K.rowShape(net, 6).depth), net.sheet, Math.abs(state.heel), state.speed]);
  });
  const half = k => { const from = log[0][k], to = Math.max(...log.map(r => r[k])); return log.find(r => r[k] > from + .5 * (to - from))[0]; };
  const [filled, tight, heeled, faster] = [1, 2, 3, 4].map(half);
  console.log(`half way after: depth ${filled.toFixed(2)} s, sheet ${tight.toFixed(2)} s, heel ${heeled.toFixed(2)} s, speed ${faster.toFixed(2)} s`);
  assert.ok(filled <= tight && tight < heeled && tight < faster);
});

test('asking what another trim would give is quick, and leaves the cloth alone', () => {
  const env = field(6), s = launch(env, 60, .75);
  hold(s, env, 60, 6);
  const net = K.of(s), kept = K.copy(net), before = JSON.stringify(s);
  const twin = { ...s, rig: { ...s.rig }, omega: 0, heelRate: 0, pitchRate: 0, heaveVelocity: 0, boomRate: 0 };
  // The quickest of ten rounds. The others also measure what else the machine is doing.
  let each = Infinity;
  for (let round = 0; round < 10; round++) {
    const start = performance.now();
    for (let i = 0; i < 40; i++) { twin.sheet = P.sheetFromTrim(i % 17 / 16, c); twin.boom = Math.sign(s.boom) * P.boomLimit(twin.sheet, c); P.aero(twin, env); }
    each = Math.min(each, (performance.now() - start) / 40);
  }
  console.log(`P.aero on a copy: ${(each * 1000).toFixed(0)} microseconds`);
  assert.ok(each < .6, `${each} ms`);
  assert.equal(K.of(s), net); assert.equal(K.of(twin), undefined);
  for (const key of ['x', 'y', 'z', 'u', 'v', 'w', 'load', 'pressure']) assert.deepEqual(net[key], kept[key]);
  assert.equal(JSON.stringify(s), before);
});

test('the best trim by that question is the best trim of the moving cloth', () => {
  const STEPS = 16, rows = [];
  for (const [twa, trim] of [[45, .9], [60, .75], [90, .42], [130, .2]]) {
    const env = field(5), s = hold(launch(env, twa, trim), env, twa, 12), side = Math.sign(s.wind.awa) || 1, asked = [], moved = [];
    for (let i = 0; i <= STEPS; i++) {
      const q = { ...s, rig: { ...s.rig }, omega: 0, heelRate: 0, pitchRate: 0, heaveVelocity: 0, boomRate: 0, sheet: P.sheetFromTrim(i / STEPS, c) };
      q.boom = -side * Math.min(P.boomLimit(q.sheet, c) + .05, Math.abs(s.wind.awa));
      const still = P.aero(q, env); asked.push(still.drive - .1 * Math.abs(still.sideForce));
      const net = K.follow(null, q, env, 0, true), line = K.ropes(q, c, env), air = K.meet(net, q, c, env);
      let forward = 0, across = 0;
      for (let k = 0; k < 300; k++) { K.step(net, air, line, dt); if (k >= 150) { forward += net.load[0] / 150; across += net.load[2] / 150; } }
      moved.push(forward - .1 * Math.abs(across));
    }
    const top = list => list.indexOf(Math.max(...list)) / STEPS;
    rows.push({ twa, asked: top(asked), moved: top(moved), 'pull asked': +Math.max(...asked).toFixed(0), 'pull moved': +Math.max(...moved).toFixed(0) });
  }
  console.table(rows);
  for (const row of rows) assert.ok(Math.abs(row.asked - row.moved) <= .101, JSON.stringify(row));
});

test('the cloth follows the state: same input, same sail, and nothing new in what is sent', () => {
  const env = field(7, { gusts: .3 }), a = launch(env, 60, .7), b = launch(env, 60, .7);
  hold(a, env, 60, 5); hold(b, env, 60, 5);
  assert.deepEqual(K.of(a).x, K.of(b).x); assert.equal(a.boom, b.boom);
  for (const key in a) assert.ok(!/cloth|net/i.test(key), key);
  // A boat that comes back over the wire with her cloth sails on exactly as before.
  const same = JSON.parse(JSON.stringify(a)), bare = JSON.parse(JSON.stringify(a));
  K.give(same, K.copy(K.of(a)));
  hold(a, env, 60, 2); hold(same, env, 60, 2); hold(bare, env, 60, 2);
  assert.ok(Math.abs(a.heel - same.heel) < 1e-9 && Math.hypot(a.x - same.x, a.y - same.y) < 1e-9, 'with her cloth');
  // Without it, as after a lost connection, a new sail is set and fills at once.
  assert.ok(Math.hypot(a.x - bare.x, a.y - bare.y) < .1 && Math.abs(a.heel - bare.heel) < 2 * D, 'with a new sail');
});

test('a boat close to leeward sails in weaker wind, and the wind keeps its momentum', () => {
  const env = field(6), s = launch(env, 90, .42);
  hold(s, env, 90, 10);
  const lee = K.leeOf(s), at = (back, across, z = 2.7) => {
    const x = lee.x + back * lee.ux - across * lee.uy, y = lee.y + back * lee.uy + across * lee.ux;
    const open = P.windAt(x, y, s.time, env, z), behind = P.windAt(x, y, s.time, { ...env, lee: [lee] }, z);
    return { open, behind, lost: Math.hypot(open.vx - behind.vx, open.vy - behind.vy) };
  };
  const deepest = back => Math.max(...Array.from({ length: 41 }, (_, i) => at(back, (i - 20) * .1).lost));
  assert.ok(deepest(5) > .1 * 6, `five metres behind: ${deepest(5)} m/s less`);
  assert.ok(deepest(5) > deepest(12) && deepest(12) > deepest(30), 'the lee fades');
  assert.equal(at(-4, 0).lost, 0); assert.equal(at(80, 0).lost, 0); assert.equal(at(6, 15).lost, 0);
  // What the air has lost across the wake is the pull on the sail.
  let lost = 0;
  for (let y = -9; y <= 9; y += .3) for (let z = .15; z < 14; z += .3) lost += 1.225 * lee.speed * at(9, y, z).lost * .09;
  const pull = Math.hypot(lee.fx, lee.fy);
  assert.ok(Math.abs(lost / pull - 1) < .12, `the wake carries ${lost.toFixed(0)} N of ${pull.toFixed(0)} N`);
  // Another boat in the lee loses way. One without neighbours is not touched.
  const speed = sources => { const boat = sim.createBoat('yacht', { x: lee.x + 9 * lee.ux, y: lee.y + 9 * lee.uy, theta: s.theta, vx: 1, vy: 0, crewPose: 2, time: s.time }, { ...env, boatId: 'yacht' });
    return P.windForState(boat, { ...env, boatId: 'yacht', lee: sources }).tws; };
  assert.ok(speed([lee]) < speed([]));
});

test('in still air nobody throws the boom about, and she stays where she is', () => {
  // The slow boat meets air from astern now and then. That is no gybe to help with a pull on the sheet.
  for (const trim of [.1, .5]) {
    const env = field(0), s = launch(env, 60, trim, 0);
    let fastest = 0;
    for (let i = 0; i < 60 * 60; i++) {
      sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, difficulty: 'easy' }, env, dt);
      if (i > 5 * 60) fastest = Math.max(fastest, Math.abs(s.boomRate));
    }
    assert.ok(fastest < .5, `the boom swings at ${fastest} rad/s`);
    assert.ok(Math.hypot(s.vx, s.vy) < .02, `she drifts at ${Math.hypot(s.vx, s.vy)} m/s`);
  }
});
