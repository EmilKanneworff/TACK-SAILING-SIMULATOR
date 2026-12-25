'use strict';
// Runs every boat into every kind of thing. What counts as inside is measured
// by fixtures/drawn-world.js, which knows only what is drawn.
//   node --test tests/contact.test.js                 a cut through the table
//   CONTACT=all node --test tests/contact.test.js     all of it, some ten minutes
const test = require('node:test'), assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const { drawnWorld } = require('./fixtures/drawn-world'), { bumper, CALM, BARE, WAYS, KNOT } = require('./fixtures/bump');
const sim = createSimulation(), W = drawnWorld(sim), H = bumper(sim, W), B = sim.profiles, P = sim.physics, C = sim.contact, FULL = process.env.CONTACT === 'all';
const TOP = { laser: 9, dinghy: 12, skiff: 25, yacht: 10, ac75: 50, ac72: 44, ferry: 10, rib: 62, jetski: 66, mahogni: 40, windsurfer: 32 }, BOATS = Object.keys(TOP);
const HARD = ['quay', 'revetment', 'pier', 'pier end', 'pile', 'mole', 'mole end', 'moored boat', 'moored boat end', 'beacon', 'small pier', 'small mole', 'small quay', 'small boat'];
const D = Math.PI / 180, dt = 1 / 60, speedOf = s => Math.hypot(s.vx, s.vy);

// ---- Shapes ----------------------------------------------------------------
test('what collides is what is drawn, without walls that cannot be seen', () => {
  let solid = 0, clear = 0;
  for (const q of W.solids) {
    if (q.afloat || q.what === 'mast' || q.what === 'platform') continue;
    const z = Math.min(q.high - .06, Math.max(q.low + .06, .3)), at = `${q.what} at ${q.x.toFixed(1)}, ${q.y.toFixed(1)}`;
    // Its middle is hard, and a quay just behind its face.
    const [x, y] = q.face ? [0, 1].map(i => (q.ring[2][i] + q.ring[3][i]) / 2 * .95 + [q.x, q.y][i] * .05) : [q.x, q.y];
    assert.ok(C.solidAt(x, y, z), `${at}: one sails through it`); solid++;
    // Half a metre outside its outline there is water, unless something else is drawn there.
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, far = (q.r || q.reach) + .5, u = q.x + far * Math.cos(a), v = q.y + far * Math.sin(a);
      if (W.near(u, v).some(o => W.depth(o, u, v, z) || o.reach && W.depth(o, u + .3, v, z) + W.depth(o, u - .3, v, z) + W.depth(o, u, v + .3, z) + W.depth(o, u, v - .3, z)) || sim.terrain.heightAt(u, v) > -.5) continue;
      const hit = C.solidAt(u, v, z);
      assert.ok(!hit || hit.penetration < .25 || hit.what === 'stone', `${at}: a wall that is not drawn, ${JSON.stringify(hit)}`); clear++;
    }
  }
  assert.ok(solid > 400 && clear > 1000, `${solid} solids, ${clear} open places`);
});

test('there is room under a jetty and between its piles, as one sees it', () => {
  const pier = W.solids.filter(q => q.what === 'pier' && q.reach > 6), open = [];
  for (const q of pier) {
    const c = Math.cos(q.angle), s = Math.sin(q.angle);
    for (let u = -q.reach + 1; u < q.reach - 1; u += .5) {
      const x = q.x + u * c, y = q.y + u * s; if (sim.terrain.heightAt(x, y) > -1) continue;
      assert.ok(C.solidAt(x, y, .9), 'the planks are hard');
      if (!C.solidAt(x, y, .3)) open.push([x, y]);
    }
  }
  assert.ok(open.length > 100, `${open.length} places under the planks`);
});

// ---- Every boat into every thing -------------------------------------------
// The tubes of the RIB are pressed in before they stop her.
const GIVE = { rib: .32 };
// A heap of stones is a stair of steps, so a hull may lie as far into the slope
// one sees as the steps are off it. The skiff's thin blades end just above a step,
// where the stair is .16 m inside the slope.
const HEAPS = new Set(['mole', 'mole end', 'small mole', 'revetment']);
function verdict(id, kind, way, kn) {
  const spot = H.find(id, kind, way); if (!spot) return null;
  const speed = kn / KNOT, seconds = kn < 3 ? 5 : 3, r = H.run(id, spot, speed, { seconds }), free = H.open(id, way, speed, seconds), at = `${id} into ${kind}, ${way}, ${kn} knots`, give = (GIVE[id] || 0) + (HEAPS.has(kind) ? id === 'skiff' ? .16 : .08 : 0);
  assert.equal(r.broke, false, `${at}: the numbers broke down`);
  assert.ok(r.deep <= .12 + give, `${at}: ${r.part} ${r.deep.toFixed(2)} m inside ${r.what}`);
  assert.ok(r.left <= (give ? .1 + give : .06), `${at}: left ${r.left.toFixed(2)} m inside ${r.leftIn}`);
  assert.ok(r.fast <= Math.max(speed, free.fast) + .25, `${at}: ${speed.toFixed(1)} m/s became ${r.fast.toFixed(1)}`);
  // Struck at more than twenty knots a light craft hops out of the water. Half a
  // second in the air is .3 m, and none is thrown a metre up.
  assert.ok(r.lift <= Math.max(kn > 20 ? .9 : .35, free.lift + .3), `${at}: lifted ${r.lift.toFixed(2)} m`);
  return r;
}
for (const id of BOATS) test(`${id}: nothing lets her through, holds her fast or throws her`, () => {
  let met = 0;
  for (const kind of HARD) for (const way of FULL ? WAYS : ['slant', 'ahead']) for (const kn of FULL ? [1, 5, 20, TOP[id]] : way === 'ahead' ? [5] : [TOP[id]]) {
    if (way === 'sideways' && kn > 5 || way === 'astern' && kn > 10) continue;
    if (verdict(id, kind, way, kn)?.touched) met++;
  }
  assert.ok(met > (FULL ? 60 : 14), `${met} meetings`);
});

// ---- Boats against boats ---------------------------------------------------
const calmBoat = (id, start) => sim.createBoat(id, { y: -9000, vx: 0, vy: 0, theta: 0, ...start }, { ...CALM, boatId: id });
const both = (a, b, seconds, each) => {
  for (let i = 0; i < seconds * 60; i++) {
    for (const s of [a, b]) sim.stepBoat(s, BARE, { ...CALM, boatId: s.boatId }, dt);
    each(sim.resolveContacts([{ id: 'a', state: a }, { id: 'b', state: b }]), i);
  }
};
const total = list => {
  let x = 0, y = 0, energy = 0;
  for (const s of list) { const c = B.get(s.boatId), b = C.load(s, c); x += c.mass * b.vx; y += c.mass * b.vy; energy += .5 * c.mass * (b.vx ** 2 + b.vy ** 2); }
  return { x, y, energy };
};

test('two boats share a blow by their weights, and nothing is added to it', () => {
  for (const [id, his, kn] of [['ferry', 'laser', 5], ['laser', 'ferry', 5], ['rib', 'yacht', 20], ['jetski', 'mahogni', 40], ['yacht', 'yacht', 5], ['ac75', 'dinghy', 20]]) {
    const c = B.get(id), d = B.get(his), a = calmBoat(id, { x: -d.beam / 2 - c.hullSections.at(-1)[0] - .9, vx: kn / KNOT }), b = calmBoat(his, { x: 0, theta: Math.PI / 2 });
    let met = 0, was = null;
    for (let i = 0; i < 150; i++) {
      for (const s of [a, b]) sim.stepBoat(s, BARE, { ...CALM, boatId: s.boatId }, dt);
      was = total([a, b]); const r = sim.resolveContacts([{ id: 'a', state: a }, { id: 'b', state: b }]), now = total([a, b]), unit = Math.min(c.mass, d.mass) * kn / KNOT;
      met += r.touched.size > 0;
      assert.ok(Math.hypot(now.x - was.x, now.y - was.y) < 1e-6 * unit, `${id} into ${his}: momentum`);
      assert.ok(now.energy < was.energy + .03 * unit * kn / KNOT, `${id} into ${his}: energy ${was.energy} became ${now.energy}`);
    }
    assert.ok(met, `${id} never met ${his}`);
  }
});

test('boats that are put inside each other are led apart, and not thrown', () => {
  for (const [id, his] of [['dinghy', 'ferry'], ['rib', 'yacht'], ['laser', 'laser'], ['jetski', 'rib']]) {
    const d = B.get(his), a = calmBoat(id, { x: -d.beam / 2 - B.get(id).beam / 2 + .3 }), b = calmBoat(his, { x: 0 });
    a.theta = b.theta = Math.PI / 2; let most = 0;
    both(a, b, 6, () => { most = Math.max(most, speedOf(a), speedOf(b)); });
    assert.ok(most < .8, `${id} in ${his}: ${most.toFixed(2)} m/s`);
    assert.ok(W.between(a, b) < .06, `${id} still ${W.between(a, b).toFixed(2)} m inside ${his}`);
  }
});

test('a light craft that is flung off at any speed comes to rest again', () => {
  for (const id of BOATS) for (const v of [12, 20, 30]) for (const way of [0, 45, 90, 135, 180]) for (const spin of [0, 5]) {
    const s = calmBoat(id, { x: 0, vx: v * Math.cos(way * D), vy: v * Math.sin(way * D) }); s.omega = spin; s.heelRate = spin; let most = 0;
    for (let i = 0; i < 120; i++) { sim.stepBoat(s, BARE, { ...CALM, boatId: id }, dt); most = Math.max(most, Math.hypot(s.vx, s.vy, s.heaveVelocity || 0)); }
    // Two blades of a metre and a half under a hull of 94 kg: flung off astern and
    // spinning, they turn the skiff's spin into way. A finer step gives the same.
    assert.ok(most < (id === 'skiff' ? 1.6 : 1.4) * v, `${id} at ${v} m/s, ${way} degrees: ${most}`); assert.ok(speedOf(s) < v, id);
  }
});
