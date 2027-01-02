'use strict';
// The drawn nets barely flog, bubble or answer a gust by themselves: sail-view.js puts
// that on the picture from what the boat's state tells of. Every boat drawn that way.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), B = sim.profiles, K = sim.cloth;
globalThis.SailingCloth = K;
require('../assets/sail-view.js');
const V = (x, y, z) => ({ x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; } });
const drawn = B.LIST.filter(c => c.drawnCloth);

// A view with a flat sail in it, boom and sheet 15 degrees out to port of the wind.
const view = (c, jib) => {
  const v = new globalThis.SailView({ model: c, V }), q = jib ? v.front : v, t = K.make(c);
  const net = jib ? t.jib : t;
  K.place(t, .26, 0, { side: 1, depth: () => .1, twist: () => 0, bendAft: 0, bendSide: 0 });
  if (jib) { K.place(net, .26, 0, { side: 1, depth: () => .1, twist: () => 0, bendAft: 0, bendSide: 0 }); net.sheet = 500; }
  const take = () => { q.net = net; q.x.set(net.x); q.y.set(net.y); q.z.set(net.z); };
  take();
  return { q, net, take };
};
// The most any node is moved off the net over `seconds`, and how far the luff is.
const moved = (c, jib, sail, wind, seconds = 3, each) => {
  const { q, net, take } = view(c, jib);
  let most = 0, luff = 0;
  for (let i = 0; i < seconds * 60; i++) {
    take();
    const s = { wind: { aws: wind, awa: -.7 } };
    q.stir(s, each ? each(i) : sail, 1 / 60);
    for (let n = 0; n < K.NODES; n++) {
      const d = Math.hypot(q.x[n] - net.x[n], q.y[n] - net.y[n], q.z[n] - net.z[n]);
      assert.ok(Number.isFinite(d), `${c.id} ${jib ? 'jib' : 'main'} has a number at every node`);
      most = Math.max(most, d);
      if (n % K.WIDE === 0 || n === K.HEAD) luff = Math.max(luff, d);
    }
  }
  return { most, luff };
};
const drawing = { luff: 0, alpha: .35 }, flogging = { luff: 1, alpha: 0 }, lifting = { luff: .35, alpha: .16 };

test('there are boats drawn this way', () => {
  assert.ok(drawn.length >= 6, drawn.map(c => c.id).join(' '));
});

for (const c of drawn) for (const jib of c.jibArea ? [false, true] : [false]) {
  const name = `${c.id} ${jib ? 'jib' : 'mainsail'}`;
  test(`${name}: still when it draws, shakes when it luffs, harder in more wind`, () => {
    const full = moved(c, jib, drawing, 6), light = moved(c, jib, flogging, 2.5), fresh = moved(c, jib, flogging, 10);
    const bubble = moved(c, jib, lifting, 8);
    assert.ok(full.most < .01, `draws without moving, ${full.most.toFixed(3)} m`);
    assert.ok(fresh.most > .1, `flogs, ${fresh.most.toFixed(3)} m`);
    assert.ok(light.most < fresh.most * .5, `less in light air, ${light.most.toFixed(3)} against ${fresh.most.toFixed(3)} m`);
    assert.ok(bubble.most > .025 && bubble.most < fresh.most, `a bubble between the two, ${bubble.most.toFixed(3)} m`);
    assert.equal(fresh.luff, 0, 'the luff stays on its mast or stay');
    assert.ok(fresh.most < 1.2, `keeps to her rig, ${fresh.most.toFixed(2)} m`);
  });
  test(`${name}: answers a gust and then settles`, () => {
    const { q, net, take } = view(c, jib);
    const run = (seconds, wind) => {
      let most = 0;
      for (let i = 0; i < seconds * 60; i++) {
        take(); q.stir({ wind: { aws: wind, awa: -.7 } }, drawing, 1 / 60);
        for (let n = 0; n < K.NODES; n++) most = Math.max(most, Math.hypot(q.x[n] - net.x[n], q.z[n] - net.z[n]));
      }
      return most;
    };
    run(3, 5);
    const gust = run(1.5, 11);
    run(12, 11);
    const after = run(1, 11);
    assert.ok(gust > .05, `the head falls off, ${gust.toFixed(3)} m`);
    assert.ok(after < gust * .5, `and comes back, ${after.toFixed(3)} m`);
  });
}

test('a jib whose sheet is let go shakes, and a struck sail does not', () => {
  const c = B.get('yacht'), { q, net, take } = view(c, true);
  const run = () => { let most = 0; for (let i = 0; i < 60; i++) { take(); q.stir({ wind: { aws: 8, awa: -.7 } }, drawing, 1 / 60); for (let n = 0; n < K.NODES; n++) most = Math.max(most, Math.abs(q.z[n] - net.z[n])); } return most; };
  net.sheet = 0;
  assert.ok(run() > .1);
  net.furl = 0;
  assert.equal(run(), 0);
});
