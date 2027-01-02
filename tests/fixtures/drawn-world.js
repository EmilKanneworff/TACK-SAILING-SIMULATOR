'use strict';
// What the harbours, the marks and the boats look like, as solids to measure
// against. Read off the drawing (harbour-model.js, harbours.js and the boat
// models), and on purpose not off contact.js, so that the two can be compared.
// Metres; x east, y north, z up. `depth` tells how far a point is inside.
const path = require('node:path');

function drawnWorld(sim, root = path.join(__dirname, '../..')) {
  const scope = {};
  require(path.join(root, 'assets/archipelago'))(scope); require(path.join(root, 'assets/sea-chart'))(scope); require(path.join(root, 'assets/sea-depth-data'))(scope); require(path.join(root, 'assets/kanal'))(scope);
  const chart = scope.SeaChart, land = sim.terrain, slip = sim.slipway, B = sim.profiles, P = sim.physics, solids = [];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const put = solid => {
    const p = solid.ring;
    solid.x ??= p.reduce((n, q) => n + q[0], 0) / p.length; solid.y ??= p.reduce((n, q) => n + q[1], 0) / p.length;
    solid.reach = p ? Math.max(...p.map(q => Math.hypot(q[0] - solid.x, q[1] - solid.y))) + (solid.spread || 0) * 5 : solid.r;
    solids.push(solid); return solid;
  };
  const post = (what, x, y, r, low, high) => put({ what, x, y, r, low, high });
  const box = (what, x, y, along, across, angle, low, high, more) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    return put({ what, low, high, angle, ...more, ring: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + i * along / 2 * c - j * across / 2 * s, y + i * along / 2 * s + j * across / 2 * c]) });
  };
  const span = (what, [a, b], [u, v], half, low, high, more = {}) => box(what, (a + u) / 2, (b + v) / 2, Math.hypot(u - a, v - b) + (more.longer || 0), 2 * half, Math.atan2(v - b, u - a), low, high, more);

  const YACHT = [[-.5, .34], [-.3, .45], [-.05, .5], [.17, .46], [.35, .29], [.46, .11], [.5, .012]], WORK = [[-.5, .4], [-.3, .49], [0, .5], [.22, .46], [.38, .3], [.47, .12], [.5, .02]];
  const boat = (cx, cy, [x, y, bearing, L, kind, id]) => {
    const a = bearing * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), at = (u, v) => [cx + x + u * c - v * s, cy + y + u * s + v * c];
    const [plan, beam, deck] = kind === 1 ? L < 7.2 ? [YACHT, .36 * L, .62] : [YACHT, .34 * L, .95 + .022 * L]
      : kind === 2 ? [WORK, 6.4, 1.75] : kind === 3 ? [WORK, .33 * L, .95 + .02 * L] : kind === 5 ? [WORK, 5.2, 1.5] : kind === 6 ? [WORK, 5.6, 1.5] : [YACHT, .335 * L, .72 + .032 * L];
    // A boat asleep there (sleepers.js) is drawn as wide as she is.
    const wide = id && B.get(id).beam || beam;
    // The sides fall in towards the waterline; .85 of the beam is what is drawn there.
    for (const [low, high, share] of [[-.35, .1, .62], [.1, .1 + (deck - .1) * .5, .85], [.1 + (deck - .1) * .5, deck, .955]])
      put({ what: 'moored', low, high, angle: a, length: L, beam: wide, kind, ring: [...plan.map(([u, v]) => at(u * L, v * wide * share)), ...plan.map(([u, v]) => at(u * L, -v * wide * share)).reverse()].reverse() });
    if (!kind) post('mast', ...at(.1 * L, 0), .07, deck, deck + L * 1.14);
  };
  const canal = {}; require('../../assets/kanal')(canal);
  for (const port of chart.ports) {
    const { cx = 0, cy = 0, deck } = port, one = port.scale === 1;
    // The bridges over the canal in Faaborg, the deck in short lengths.
    for (const [a, b, u, v, half, low, high] of canal.TackCanal?.bars[port.id] || []) span('bridge', [cx + a, cy + b], [cx + u, cy + v], half, low, high);
    for (const [, stone, line, width = stone ? 1.45 : .85, closed, floating] of port.docks) for (let i = 1; i < line.length; i++) {
      const [a, b] = line[i - 1], [u, v] = line[i], len = Math.hypot(u - a, v - b), c = (u - a) / len, s = (v - b) / len;
      if (len < (one ? .3 : .1)) continue;
      if (!one) {
        span(stone ? 'small mole' : 'small pier', [a, b], [u, v], stone ? .725 : .425, stone ? -1.325 : .31, stone ? .625 : .65, { longer: .12 });
        if (stone || len < 1.6) continue;
        const n = Math.ceil(len / 4);
        for (let k = 0; k <= n; k++) for (const side of [-.47, .47]) post('pile', a + (u - a) * k / n - side * s, b + (v - b) * k / n + side * c, .075, -1.92, 1.08);
        if (len > 5) {
          const x = (a + u) / 2 - s * 1.4, y = (b + v) / 2 + c * 1.4;
          if (land.heightAt(x, y) < -1 && land.dockClear(x, y, .61)) box('small boat', x, y, 3.8, 1.24, Math.atan2(v - b, u - a), -.02, .5);
        }
        continue;
      }
      if (stone) { span('mole', [a, b], [u, v], width / 2 + 1.8, -2, 1.35, { longer: 1.2, spread: 0, narrow: (width / 2 + 1.1) / 3.35, ends: 0 }); continue; }
      if (floating) { span('pier', [a, b], [u, v], width / 2, -.2, .55); continue; }
      if (closed) { span('platform', [a, b], [u, v], .15, .72, 1.08, { longer: .3 }); }
      else span('pier', [a, b], [u, v], width / 2, .78, 1.04);
      const n = Math.max(1, Math.round(len / 4));
      for (let k = 0; k <= n; k++) for (const side of closed ? [0] : [-1, 1]) { const q = side * (width / 2 - .1); post('pile', a + (u - a) * k / n - q * s, b + (v - b) * k / n + q * c, .1, -3, 1.3); }
    }
    // The moored boats as the game has them, those asleep among them (sleepers.js).
    (sim.chart.ports.find(p => p.id === port.id)?.boats || port.boats || []).forEach(q => boat(cx, cy, q));
    (port.piles || []).forEach(([x, y], i) => post('pile', cx + x, cy + y, .12, -3, 1.4 + hash(i) * .6));
    for (const [, x, y, color, height] of port.beacons) {
      const base = one ? Math.max(-2, land.heightAt(x, y)) : -2, half = !one ? .19 : color === 'leading' ? .175 : .35;
      if (land.heightAt(x, y) < 0) post('beacon', x, y, half, base, one ? Math.max(base + 2.2, height) - 1 : Math.min(height, 5.6));
    }
    if (!one) {
      const range = { 'lyo-havn': 15, 'korshavn-bro': 10, 'fjellebroen-havn': 20 }[port.id];
      for (const { points } of land.ISLANDS) for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i], len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len >= 1 && len <= range && [a, b].every(q => Math.hypot(port.x - q.x, port.y - q.y) <= range)) span('small quay', [a.x, a.y], [b.x, b.y], .575, -1.26, .84, { longer: .18 });
      }
      continue;
    }
    const owner = land.ISLANDS.find(i => i.id === land.sample(cx, cy).island), town = port.radius > 200;
    // At Faaborg the canal cuts the land in two, and both halves have quays.
    const lands = [owner, ...land.ISLANDS.filter(i => i !== owner && (i.id === 'fyn' || i.id === 'faaborg-havnekvarter') && i.points.some(p => Math.hypot(p.x - cx, p.y - cy) < port.radius + 12))];
    for (const island of lands) {
    let area = 0; island.points.forEach((p, i) => { const q = island.points[(i + 1) % island.points.length]; area += p.x * q.y - q.x * p.y; });
    for (const [from, to] of island.quays || []) for (let i = from + 1; i <= to; i++) {
      let a = island.points[i - 1], b = island.points[i];
      if (Math.hypot(a.x - cx, a.y - cy) > port.radius + 12 && Math.hypot(b.x - cx, b.y - cy) > port.radius + 12) continue;
      if (area < 0) [a, b] = [b, a];
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), nx = dy / len, ny = -dx / len, at = (run, out) => [a.x + dx * run / len + nx * out, a.y + dy * run / len + ny * out];
      const mid = [(a.x + b.x) / 2 - cx, (a.y + b.y) / 2 - cy], loose = port.id === 'faaborg-havn' && (() => { const [p, q, u, v] = [-171, -26, -105, -80.5], d = Math.hypot(u - p, v - q), t = ((mid[0] - p) * (u - p) + (mid[1] - q) * (v - q)) / d; return t > -3 && t < d + 3 && Math.abs((mid[0] - p) * (v - q) - (mid[1] - q) * (u - p)) / d < 3; })();
      const free = (x, y) => !slip?.over(x, y) && !(slip && Math.abs(slip.local(x, y).v) < slip.wall.at + 3.2 && Math.abs(slip.local(x, y).u) < 3);
      // The face: solid land from its edge and two metres in. A point there
      // counts from the nearest open face, so the joints are no obstacle.
      if (len > .01) put({ what: loose ? 'revetment' : 'quay', low: -3, high: deck, angle: Math.atan2(dy, dx), normal: [nx, ny], length: len, face: true, ring: [at(0, 0), at(len, 0), at(len, -2), at(0, -2)].reverse() });
      if (loose) continue;
      const n = Math.max(1, Math.round(len / 3.2));
      for (let k = 0; k <= n; k++) if (!town || k % 2 === 0) { const [x, y] = at(len * k / n, .1); if (free(x, y)) box('timber', x, y, .24, .22, Math.atan2(dy, dx), -3, deck - (town ? .25 : .1)); }
      if (town) for (let run = 5; run < len - 1; run += 5.5) { const [x, y] = at(run, .17); if (free(x, y)) box('tyre', x, y, .75, .26, Math.atan2(dy, dx), .25, 1); }
    }
    }
  }
  for (const q of sim.gear.buoys) put({ what: 'mooring buoy', x: q.x, y: q.y, r: .42, low: -.24, high: .56, afloat: true });
  for (const [, x, y] of chart.marks) put({ what: 'mark', x, y, r: .45, low: -.25, high: .45, afloat: true });

  const cells = new Map(), key = (i, j) => i * 65536 + j, cell = v => Math.floor(v / 16);
  for (const solid of solids) for (let i = cell(solid.x - solid.reach - 14); i <= cell(solid.x + solid.reach + 14); i++) for (let j = cell(solid.y - solid.reach - 14); j <= cell(solid.y + solid.reach + 14); j++) { const k = key(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(solid); }
  const near = (x, y) => cells.get(key(cell(x), cell(y))) || [];

  // How far a point is inside a solid, 0 outside. `slack` widens it.
  function depth(solid, x, y, z) {
    if (z <= solid.low || z >= solid.high) return 0;
    if (solid.r) return Math.max(0, solid.r - Math.hypot(x - solid.x, y - solid.y));
    const ring = solid.ring; let least = Infinity;
    for (let i = 0; i < ring.length; i++) {
      const [a, b] = ring[i], [u, v] = ring[(i + 1) % ring.length], ex = u - a, ey = v - b, len = Math.hypot(ex, ey);
      if (len < 1e-6) continue;
      // Rings run clockwise or not; the middle tells which side is in.
      const side = Math.sign(ex * (solid.y - b) - ey * (solid.x - a)), d = side * (ex * (y - b) - ey * (x - a)) / len - (solid.narrow ? solid.narrow * (z + 2) * (Math.abs(ex * Math.cos(solid.angle) + ey * Math.sin(solid.angle)) > .9 * len ? 1 : 0) : 0);
      if (d <= 0) return 0;
      if (solid.face && i !== 2) continue;
      least = Math.min(least, d);
    }
    // Up through the top of a low thing, or down under a plank, may be shorter.
    return solid.what === 'quay' || solid.what === 'revetment' ? least : Math.min(least, solid.high - z, solid.low > 0 ? z - solid.low : Infinity);
  }

  // ---- The boats ---------------------------------------------------------
  // The deck edge as drawn: a sheer stands higher at the ends than amidships.
  const top = (c, x) => B.deckAt(c, x) ?? c.deckY;
  // Half the width of a hull at a place along her and a height, as drawn.
  function halfAt(c, x, y) {
    const wide = B.halfBeamAt(c, x);
    if (wide <= 0 || y > top(c, x) + .02) return -1;
    if (B.hullBottom(c, x, 0) > y) return -1;
    if (B.hullBottom(c, x, wide * .999) <= y) return wide;
    let low = 0, high = wide;
    for (let i = 0; i < 18; i++) { const m = (low + high) / 2; if (B.hullBottom(c, x, m) <= y) low = m; else high = m; }
    return low;
  }
  const skins = new Map();
  function skin(c) {
    const id = c.id; if (skins.has(id)) return skins.get(id);
    const points = [], x0 = c.hullSections[0][0], x1 = c.hullSections.at(-1)[0], n = Math.ceil((x1 - x0) / .2);
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, keel = B.hullBottom(c, x, 0), wide = B.halfBeamAt(c, x);
      for (let k = 0; k <= 5; k++) { const y = keel + (top(c, x) - keel) * k / 5, half = Math.max(0, halfAt(c, x, y)); for (const z of half ? [-half, half] : [0]) for (const o of c.hullOffsets || [0]) points.push({ x, y, z: z + o, part: 'hull', half: wide }); }
    }
    const w = c.waterBlades;
    if (w && !c.sailboard) for (const [blade, part, offsets] of [[w.board, 'keel', [0]], [w.rudder, 'rudder', c.rudderOffsets || [0]]]) for (const z of offsets) for (let k = 0; k <= 4; k++) for (const e of [-.5, .5]) points.push({ x: blade.x + e * blade.chord * (1 - k * .05), y: blade.root + (blade.tip - blade.root) * k / 4, z, part });
    // Wings are whole panels from the gunwale out to the rail.
    if (c.wings) for (let k = 0; k <= 12; k++) for (const v of [.4, .7, 1]) for (const s of [-1, 1]) { const q = c.wings; points.push({ x: q.from + (q.to - q.from) * k / 12, y: q.low + q.rise * v, z: s * (q.inner + (q.outer - q.inner) * v), part: 'wing' }); }
    // The pole ahead of the bow.
    if (c.wings) for (let k = 0; k <= 8; k++) points.push({ x: c.stemHead.x + (c.gennakerTackX - c.stemHead.x) * k / 8, y: c.stemHead.y + (c.gennakerTackY - c.stemHead.y) * k / 8, z: 0, part: 'sprit' });
    if (c.kind !== 'motor') for (let k = 0; k <= 24; k++) points.push({ x: c.mastX, y: c.deckY + (c.mastTop - c.deckY) * k / 24, z: 0, part: 'mast' });
    skins.set(id, points); return points;
  }
  const outer = c => (c.hullOffsets ? Math.max(...c.hullOffsets) + (c.hullBeam || 0) / 2 : c.beam / 2);
  function frame(s) {
    const a = P.axes(s.theta), base = P.bodyOffset(s, { x: 0, y: 0, z: 0 }), axes = ['x', 'y', 'z'].map(k => { const q = P.bodyOffset(s, { x: 0, y: 0, z: 0, [k]: 1 }); return [(q.f - base.f) * a.fx + (q.r - base.r) * a.rx, (q.f - base.f) * a.fy + (q.r - base.r) * a.ry, q.up - base.up]; });
    return { s, axes, out: (x, y, z) => { const d = [x - s.x, y - s.y, z - (s.heave || 0)]; return axes.map(e => e[0] * d[0] + e[1] * d[1] + e[2] * d[2]); }, in: p => [0, 1, 2].map(i => [s.x, s.y, s.heave || 0][i] + p.x * axes[0][i] + p.y * axes[1][i] + p.z * axes[2][i]) };
  }
  // How far a point is inside a hull, from the nearest side.
  function inHull(c, f, x, y, z) {
    const [u, up, v] = f.out(x, y, z); if (u < c.hullSections[0][0] || u > c.hullSections.at(-1)[0] || up > top(c, u)) return 0;
    let best = 0; for (const o of c.hullOffsets || [0]) { const half = halfAt(c, u, up); if (half > Math.abs(v - o)) best = Math.max(best, Math.min(half - Math.abs(v - o), u - c.hullSections[0][0], c.hullSections.at(-1)[0] - u)); }
    return best;
  }
  // The corner of a block at a height. A mole is narrower higher up, and its
  // corners stand further in.
  function at(solid, [u, v], z) {
    const w = -(u - solid.x) * Math.sin(solid.angle || 0) + (v - solid.y) * Math.cos(solid.angle || 0), k = solid.narrow ? Math.sign(w) * solid.narrow * (z + 2) : 0;
    return [u + k * Math.sin(solid.angle || 0), v - k * Math.cos(solid.angle || 0)];
  }
  // How far a post, or the corner of a block, stands in under the edge of a wing
  // and up through it. A low thing that only just reaches it is not far in.
  function inWing(c, f, x, y, low, high, r = 0) {
    const q = c.wings; if (!q) return 0; const z0 = f.s.heave || 0, a = f.out(x, y, z0), b = f.out(x, y, z0 + 1), k = q.rise / (q.outer - q.inner); let most = 0;
    // An upright line meets the plane of each panel in one place.
    for (const s of [-1, 1]) {
      const run = b[1] - a[1] - k * s * (b[2] - a[2]); if (Math.abs(run) < 1e-6) continue;
      const t = (q.low + k * (s * a[2] - q.inner) - a[1]) / run, z = z0 + t, u = a[0] + t * (b[0] - a[0]), side = s * (a[2] + t * (b[2] - a[2]));
      if (side > q.inner && z > low && z < high) most = Math.max(most, Math.min(q.outer - side + r, u - q.from + r, q.to - u + r, high - z));
    }
    return most;
  }
  // The deepest overlap of a boat with everything drawn: how far, what and which part.
  function overlap(s, except) {
    const c = B.get(s.boatId), list = near(s.x, s.y); let worst = { depth: 0, what: null, part: null };
    if (!list.length) return worst;
    const f = frame(s), points = skin(c).map(p => [...f.in(p), p]), reach = c.length * .6 + c.beam * .5, note = (d, what, part, x, y, z) => { if (d > worst.depth) worst = { depth: d, what, part, x, y, z }; };
    // The sides of a quay run in under each other at its corners. There the
    // nearest side counts, and outside a sharp corner there is only water.
    const faces = list.filter(q => q.face && !except?.(q) && Math.hypot(q.x - s.x, q.y - s.y) <= q.reach + reach);
    if (faces.length) for (const [x, y, z, p] of points) {
      let least = Infinity, side = null; for (const q of faces) if (z > q.low && z < q.high) { const d = depth(q, x, y, z); if (d && d < least) { least = d; side = q; } }
      if (side && land.heightAt(x, y) > -1) note(least, side.what, p.part, x, y, z);
    }
    for (const solid of list) {
      if (solid.face || except?.(solid) || solid.afloat || Math.hypot(solid.x - s.x, solid.y - s.y) > solid.reach + reach) continue;
      for (const [x, y, z, p] of points) if (z > solid.low && z < solid.high) { const d = depth(solid, x, y, z); note(p.part === 'wing' ? Math.min(d, solid.high - z) : d, solid.what, p.part, x, y, z); }
      if (solid.r) for (let z = Math.max(solid.low, -.6); z < Math.min(solid.high, 2); z += .15) { const d = inHull(c, f, solid.x, solid.y, z); if (d) note(d + solid.r, solid.what, 'hull', solid.x, solid.y, z); }
      if (solid.r) { const d = inWing(c, f, solid.x, solid.y, solid.low, solid.high, solid.r); if (d) note(d, solid.what, 'wing', solid.x, solid.y, solid.high); }
      else if (c.wings && solid.ring && !solid.face) for (const q of solid.ring) { const [x, y] = at(solid, q, (s.heave || 0) + c.wings.low), d = inWing(c, f, x, y, solid.low, solid.high); if (d) note(d, solid.what, 'wing', x, y, solid.high); }
      if (solid.ring && !solid.face) for (const [u, v] of solid.ring) for (let z = Math.max(solid.low, -.5) + .02; z < Math.min(solid.high, 2); z += .12) {
        const [x, y] = at(solid, [u, v], z);
        const d = inHull(c, f, x, y, z); if (d) note(d, solid.what, 'hull', x, y, z);
      }
    }
    return worst;
  }
  function between(a, b) {
    const ca = B.get(a.boatId), cb = B.get(b.boatId), fa = frame(a), fb = frame(b); let worst = 0;
    if (Math.hypot(a.x - b.x, a.y - b.y) > (ca.length + cb.length) * .55 + (ca.beam + cb.beam) / 2) return 0;
    for (const p of skin(ca)) if (p.part === 'hull') worst = Math.max(worst, inHull(cb, fb, ...fa.in(p)));
    for (const p of skin(cb)) if (p.part === 'hull') worst = Math.max(worst, inHull(ca, fa, ...fb.in(p)));
    return worst;
  }
  return { solids, near, depth, overlap, between, frame, skin, halfAt, inHull, outer, chart };
}
module.exports = { drawnWorld };
