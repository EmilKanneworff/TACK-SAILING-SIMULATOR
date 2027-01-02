'use strict';
// Turbåd 43 is drawn as cloth: nets that are moved by the boat's state and give
// nothing back. The physics sails her by the table.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), P = sim.physics, K = sim.cloth, D = P.DEG, dt = 1 / 60;
const env = { ...P.DEFAULT_ENV, boatId: 'yacht', difficulty: 'hard', windReferenceHeight: 2, speed: 6, direction: 0,
  gusts: 0, waveHeight: 0, chop: 0, shelter: false, helmHold: true };
const launch = twa => {
  const theta = (90 - twa) * D;
  return sim.createBoat('yacht', { x: 0, y: -13000, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta),
    sheet: P.sheetFromTrim(.88, 'yacht'), crewPose: 2 }, env);
};
const step = (s, twa) => {
  const theta = (90 - twa) * D, off = P.wrap(theta - s.theta);
  sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), steerDigital: false, trim: 0, crewPose: 2, difficulty: 'hard' }, env, dt);
};
// Sail her, and draw her once a step as a screen does.
const sailDrawn = (s, twa, seconds, net, watch) => {
  for (let i = 0; i < seconds * 60; i++) {
    step(s, twa);
    net = K.sketch(net, s, env, dt);
    watch?.(i, net);
  }
  return net;
};

test('drawing the cloth changes nothing in how she sails', () => {
  const c = P.configFor('yacht');
  assert.ok(c.drawnCloth && !c.cloth);
  const a = launch(45), b = launch(45);
  sailDrawn(a, 45, 5); sailDrawn(a, 135, 5);
  for (let i = 0; i < 300; i++) step(b, 45);
  for (let i = 0; i < 300; i++) step(b, 135);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.equal(K.of(a), undefined);
});

test('after a tack the whole jib stands to leeward, also her head behind the mast', () => {
  const s = launch(45), net = sailDrawn(s, 135, 60, sailDrawn(s, 45, 30)), { jib } = net, side = Math.sign(jib.z[K.CLEW]);
  for (let row = 1; row < K.ROWS; row++)
    for (let i = 2; i < K.WIDE; i += 2) assert.ok(side * jib.z[row * K.WIDE + i] > 0, `row ${row}, ${i} of ${K.COLS} from the luff`);
});

test('her two sails lie quietly close-hauled', () => {
  let main = 0, front = 0, n = 0;
  sailDrawn(launch(45), 45, 30, undefined, (i, net) => {
    if (i < 20 * 60) return;
    const rms = t => Math.sqrt(t.u.reduce((a, u, k) => a + u * u + t.v[k] ** 2 + t.w[k] ** 2, 0) / K.NODES);
    main += rms(net); front += rms(net.jib); n++;
  });
  // With a narrow head the mainsail flogged at 6 m/s here without a pause.
  assert.ok(main / n < 1, `mainsail ${(main / n).toFixed(2)} m/s`);
  assert.ok(front / n < 1, `jib ${(front / n).toFixed(2)} m/s`);
  console.log(`quiet: main ${(main / n).toFixed(2)} m/s, jib ${(front / n).toFixed(2)} m/s`);
});

// Each sail is stepped every fourth picture. Drawn only then, it moved in jerks.
test('her sails move in every picture, not only when they are stepped', () => {
  for (const which of ['main', 'jib']) {
    let last = null, still = 0, moved = 0;
    sailDrawn(launch(150), -150, 12, undefined, (i, net) => {
      if (i < 2 * 60) return;
      const t = which === 'jib' ? net.jib : net, part = t.part ?? 1;
      const node = 5 * K.WIDE + K.COLS, at = [0, 1, 2].map(a => { const q = a * K.NODES + node, now = [t.x, t.y, t.z][a][node]; return t.was[q] + (now - t.was[q]) * part; });
      if (last) { const d = Math.hypot(...at.map((v, a) => v - last[a])); if (d > 1e-4) moved++; else still++; }
      last = at;
    });
    assert.ok(still < .2 * (still + moved), `${which}: still in ${still} of ${still + moved} pictures`);
  }
});

// How deep the belly of one row stands to leeward of its chord, as a share of the chord.
const belly = (net, row, s) => K.rowShape(net, row).depth * -Math.sign(s.wind.awa);

// Close-hauled with the sheet eased, the soft main used to turn its belly to windward.
for (const [trim, speed] of [[.88, 6], [.88, 9], [.63, 9], [.88, 12]])
  test(`both sails belly to leeward on both tacks, sheet ${trim}, ${speed} m/s`, () => {
    for (const twa of [42, -42, 90, -90]) {
      const here = { ...env, speed }, theta = (90 - twa) * D;
      const s = sim.createBoat('yacht', { x: 0, y: -13000, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta),
        sheet: P.sheetFromTrim(trim, 'yacht'), crewPose: 2 }, here);
      let net;
      for (let i = 0; i < 30 * 60; i++) {
        const off = P.wrap(theta - s.theta);
        sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), steerDigital: false, trim: 0, crewPose: 2, difficulty: 'hard' }, here, dt);
        net = K.sketch(net, s, here, dt);
        if (i < 20 * 60 || i % 30) continue;
        const lee = -Math.sign(s.wind.awa);
        for (const row of [2, 5, 8]) {
          assert.ok(belly(net, row, s) > 0, `main row ${row} at twa ${twa}: ${belly(net, row, s)}`);
          assert.ok(belly(net.jib, row, s) > 0, `jib row ${row} at twa ${twa}: ${belly(net.jib, row, s)}`);
        }
        // No place in the jib stands through the main.
        const jib = net.jib;
        for (let j = 0; j < K.ROWS; j++) for (let c = 1; c < K.WIDE; c++) {
          const n = j * K.WIDE + c, move = K.beside(net, jib.x[n], jib.y[n], jib.z[n], lee, 0);
          assert.ok(!move, `jib row ${j}, ${c} is through the main at twa ${twa}`);
        }
      }
    }
  });

test('a place of another sail to windward of the main is moved to leeward of it', () => {
  const s = launch(45), net = sailDrawn(s, 45, 20), lee = -Math.sign(s.wind.awa), n = 5 * K.WIDE + 6;
  const x = net.x[n], y = net.y[n], z = net.z[n] - lee * .3, move = K.beside(net, x, y, z, lee);
  assert.ok(move && lee * move.z > .3);
  assert.equal(K.beside(net, x + move.x, y, z + move.z + lee * .01, lee), null);
});

test('only one headsail flies at a time', () => {
  const scope = {};
  for (const name of ['powerboat-lines', 'skiff', 'longship', 'boats']) require('../assets/simulation/' + name)(scope);
  const rule = scope.SailingBoats.headsailRule;
  let jib = { down: false, held: false };
  const go = (hoist, ordered) => (jib = rule(jib, hoist, ordered));
  assert.equal(go(0, true).down, false); // the extra sail still waits for its wind
  assert.equal(go(.2, true).change, 'in');
  for (const hoist of [.6, 1, .4]) assert.equal(go(hoist, true).down, true);
  assert.equal(go(0, true).down, true); // changing from one extra sail to another
  assert.equal(go(.5, false).down, true);
  assert.equal(go(0, false).change, 'out');
  // A jib the sailor took down stays down.
  jib = { down: true, held: false };
  go(1, true);
  assert.equal(go(0, false).down, true);
});

// She sails by the table, so nothing in the physics says which way her nets bulge.
// Backwinded by the jib and twisted off at the head, her mainsail stood inside out.
test('close-hauled her mainsail bellies to leeward from foot to head, on both tacks', () => {
  for (const speed of [5, 10, 14]) for (const twa of [45, -45]) {
    const field = { ...env, speed }, theta = (90 - twa) * D;
    const s = sim.createBoat('yacht', { x: 0, y: -13000, theta, vx: 2 * Math.cos(theta), vy: 2 * Math.sin(theta),
      sheet: P.sheetFromTrim(.88, 'yacht'), crewPose: 2 }, field);
    let net;
    for (let i = 0; i < 30 * 60; i++) {
      const off = P.wrap(theta - s.theta);
      sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega, -1, 1), steerDigital: false, trim: 0, crewPose: 2, difficulty: 'hard' }, field, dt);
      net = K.sketch(net, s, field, dt);
    }
    // The boom to starboard is leeward to starboard, and a depth to starboard is positive.
    const lee = Math.sign(s.boom);
    for (let row = 1; row < K.ROWS; row++) {
      const depth = lee * K.rowShape(net, row).depth;
      assert.ok(depth > 0, `${speed} m/s, ${twa}: row ${row} bellies ${(100 * depth).toFixed(1)} % of its chord to leeward`);
    }
  }
});

test('in a tack the old sheet is let run, and the jib is hauled home by the winch', () => {
  require('../assets/simulation/tack-phase.js');
  const s = launch(45), net = sailDrawn(s, 45, 20), before = net.jib.line;
  let free = 0, hauling = [], boat = s;
  sailDrawn(s, -45, 30, net, (i, n) => {
    const phase = n.jib.tack?.phase;
    if (phase === 'slip') free = Math.max(free, n.jib.line - before);
    if (phase === 'hal') hauling.push(n.jib.line);
  });
  assert.ok(free > .15 * net.jib.net.clewReach, `${free}`);
  assert.ok(hauling.length > 60 && hauling.at(-1) < hauling[0], `${hauling[0]} ${hauling.at(-1)}`);
  assert.ok(Math.abs(net.jib.line - before) < .2, `${before} ${net.jib.line}`);
});
