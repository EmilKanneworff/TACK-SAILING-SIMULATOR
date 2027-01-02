// "Reparér båd?": every boat is put back where she floats, on the drawn chart.
const test = require('node:test');
const assert = require('node:assert');
const { createSimulation } = require('../assets/simulation/node');
const scope = {};
require('../assets/simulation/damage.js')(scope);
const D = scope.TackDamage, sim = createSimulation(), land = sim.terrain, { ids } = require('./boats.cjs');
const depth = (x, y) => -land.heightAt(x, y);

// A spot on a shore and the way out to sea from it.
function shore() {
  for (const island of land.ISLANDS.filter(i => !i.outer)) for (let i = 1; i < island.points.length; i++) {
    const a = island.points[i - 1], b = island.points[i], len = Math.hypot(b.x - a.x, b.y - a.y); if (len < 6) continue;
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; let n = [(b.y - a.y) / len, (a.x - b.x) / len];
    if (land.heightAt(x + 8 * n[0], y + 8 * n[1]) > 0) n = [-n[0], -n[1]];
    if (depth(x + 60 * n[0], y + 60 * n[1]) > 6 && depth(x - 5 * n[0], y - 5 * n[1]) < -.3) return { x, y, n };
  }
}

test('every boat on land is put in water that floats her, close by, stem away from the shore', () => {
  const s = shore();
  assert.ok(s, 'no shore found');
  for (const id of ids) {
    const c = sim.profiles.get(id), at = { x: s.x - 4 * s.n[0], y: s.y - 4 * s.n[1], theta: Math.atan2(-s.n[1], -s.n[0]) };
    const free = (x, y, theta) => sim.contact.fits(c, x, y, theta);
    const spot = D.refloat(c, at, { depth, free });
    assert.ok(spot?.moved, id + ': not moved');
    const deep = D.hullDepth(c), cs = Math.cos(spot.theta), sn = Math.sin(spot.theta);
    for (const f of [-.5, 0, .5]) assert.ok(depth(spot.x + cs * f * c.length, spot.y + sn * f * c.length) >= deep + .4, id + ': too shallow ' + deep);
    assert.ok(free(spot.x, spot.y, spot.theta), id + ': in something solid');
    assert.ok(Math.hypot(spot.x - at.x, spot.y - at.y) < 250, id + ': far ' + Math.hypot(spot.x - at.x, spot.y - at.y).toFixed(0));
    const ahead = depth(spot.x + cs * (c.length * 1.5 + 3), spot.y + sn * (c.length * 1.5 + 3));
    assert.ok(ahead >= deep, id + ': stem towards land');
    assert.ok(cs * (spot.x - at.x) + sn * (spot.y - at.y) > -1e-6, id + ': not away from where she was');
  }
});

test('afloat with room she stays where she is', () => {
  for (const id of ids) {
    const c = sim.profiles.get(id), at = { x: -1500, y: -2420, theta: 1 };
    assert.deepStrictEqual(D.refloat(c, at, { depth, free: (x, y, h) => sim.contact.fits(c, x, y, h) }), { ...at, moved: false }, id);
  }
});
