'use strict';
// Sails one boat into one thing and measures what became of them. The measure
// is drawn-world.js, which knows only what is drawn.
const KNOT = 1.94384, D = Math.PI / 180;
const CALM = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'hard' };
const BARE = { difficulty: 'hard', steer: 0, trim: 0, sheetTarget: 0, crewPose: 1, rig: { mainDown: true, jibDown: true }, motor: { throttle: 0 } };
const ROUND = Array.from({ length: 16 }, (_, i) => i * Math.PI / 8);
const WAYS = ['ahead', 'slant', 'glance', 'astern', 'sideways'];

function bumper(sim, W) {
  const P = sim.physics, B = sim.profiles, land = sim.terrain;
  // Where a thing can be met: a spot on its skin and the way out from it.
  function* faces(kind) {
    const side = (s, out, along) => { const a = s.angle, n = [-Math.sin(a) * out, Math.cos(a) * out], t = [Math.cos(a), Math.sin(a)]; return { n, t, along }; };
    for (const s of W.solids) {
      if (kind === 'quay' && s.what === 'quay' && s.length > 14) for (const f of [.5, .3, .7]) { const [a, b] = [s.ring[3], s.ring[2]]; yield { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, n: s.normal }; }
      if (kind === 'revetment' && s.what === kind) { const [a, b] = [s.ring[3], s.ring[2]]; for (const f of [.5, .3, .7]) yield { x: a[0] + (b[0] - a[0]) * f + s.normal[0], y: a[1] + (b[1] - a[1]) * f + s.normal[1], n: s.normal }; }
      if (s.r && (kind === s.what || kind === 'pile' && s.what === 'pile')) { if (kind === 'pile' && s.r !== .12) continue; for (const a of ROUND) { const n = [Math.cos(a), Math.sin(a)]; yield { x: s.x + n[0] * s.r, y: s.y + n[1] * s.r, n }; } }
      const boxed = { pier: ['pier', 0], 'pier end': ['pier', 1], mole: ['mole', 0], 'mole end': ['mole', 1], 'moored boat': ['moored', 0], 'moored boat end': ['moored', 1], 'small pier': ['small pier', 0], 'small mole': ['small mole', 0], 'small quay': ['small quay', 0], 'small boat': ['small boat', 0] }[kind];
      if (!boxed || s.what !== boxed[0] || s.what === 'moored' && s.high < .6) continue;
      const c = Math.cos(s.angle), q = Math.sin(s.angle), u = Math.max(...s.ring.map(p => (p[0] - s.x) * c + (p[1] - s.y) * q)), v = Math.max(...s.ring.map(p => (p[1] - s.y) * c - (p[0] - s.x) * q));
      if (!boxed[1] && u < (kind.startsWith('small') ? 1.5 : 3.5)) continue;
      for (const k of [-1, 1]) for (const f of boxed[1] ? [0] : [.1, -.45, .45]) yield boxed[1] ? { x: s.x + k * u * c, y: s.y + k * u * q, n: [k * c, k * q] } : { x: s.x + u * f * c - v * k * q, y: s.y + u * f * q + v * k * c, n: [-k * q, k * c] };
    }
    // The first map's shores only, at the same corners as before the sea grew.
    if (kind === 'shore' || kind === 'stony shore') for (const island of land.ISLANDS.filter(i => !i.outer)) {
      const p = island.points, quay = new Set((island.quays || []).flatMap(([a, b]) => Array.from({ length: b - a }, (_, i) => a + 1 + i)));
      for (let i = island.added ? island.added + 8 : 1; i < p.length; i += 7) {
        const [a, b] = [p[i - 1], p[i]], len = Math.hypot(b.x - a.x, b.y - a.y); if (len < 4 || quay.has(i)) continue;
        const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; let n = [(b.y - a.y) / len, (a.x - b.x) / len]; if (land.heightAt(x + 4 * n[0], y + 4 * n[1]) > 0) n = n.map(v => -v);
        if ((sim.gear.bottomAt(x + 2 * n[0], y + 2 * n[1]) === 'stone') !== (kind === 'stony shore')) continue;
        yield { x, y, n };
      }
    }
  }
  // Lays her `gap` metres off the spot, with the part that leads in front of it.
  function lay(id, face, way, gap) {
    const c = B.get(id), into = Math.atan2(-face.n[1], -face.n[0]), turn = { ahead: 0, slant: 45, glance: 72, astern: 0, sideways: 0 }[way] * D;
    const course = into + turn, theta = course + (way === 'astern' ? Math.PI : way === 'sideways' ? Math.PI / 2 : 0), a = P.axes(theta);
    let most = -Infinity, lead = null;
    for (const p of W.skin(c)) if (p.part === 'hull' || p.part === 'wing' || p.part === 'sprit') { const x = p.x * a.fx + p.z * a.rx, y = p.x * a.fy + p.z * a.ry, d = -(x * face.n[0] + y * face.n[1]) - Math.abs(p.x) * 1e-3 * (way === 'sideways'); if (d > most) { most = d; lead = [x, y]; } }
    if (way === 'ahead' || way === 'astern') if (!c.hullOffsets) { const t = [-face.n[1], face.n[0]], k = 0 * t[0]; lead = [-face.n[0] * most + k, -face.n[1] * most]; }
    return { x: face.x + face.n[0] * gap - lead[0], y: face.y + face.n[1] * gap - lead[1], theta, course };
  }
  const still = new Map();
  function calmHeave(id) { if (!still.has(id)) { const s = sim.createBoat(id, { x: 0, y: -5000, theta: 0 }, { ...CALM, boatId: id }); still.set(id, s.heave); } return still.get(id); }
  const draught = c => Math.max(c.hullDepth - c.deckY, -(c.waterBlades?.board.tip ?? 0), -(c.waterBlades?.rudder.tip ?? 0), (c.foilDrop || 0) * .75);
  // The ends of all that hangs down under a foiler, as she floats in open water.
  const under = new Map();
  function low(id) {
    if (!under.has(id)) { const s = sim.createBoat(id, { x: 0, y: -5000, theta: 0 }, { ...CALM, boatId: id }); under.set(id, sim.contact.load(s, B.get(id)).bars.flatMap(q => [[q.ax, q.ay, q.az], [q.bx, q.by, q.bz]]).filter(q => q[1] < 0)); }
    return under.get(id);
  }
  // Foils are not among what is measured, and yet none may begin inside a wall.
  function pierced(id, at) {
    const env = { ...CALM, boatId: id }, s = sim.createBoat(id, { x: at.x, y: at.y, theta: at.theta, vx: 0, vy: 0 }, env), log = sim.contact.trace(true); log.length = 0;
    sim.stepBoat(s, BARE, env, 1 / 60); const bad = log.some(q => q.gap < -.03); sim.contact.trace(false); return bad;
  }
  function free(id, spot, kind, run) {
    const c = B.get(id), shore = kind.endsWith('shore');
    for (const back of [0, run / 2, run]) {
      const s = { boatId: id, theta: spot.theta, heel: 0, pitch: 0, heave: calmHeave(id), x: spot.x - Math.cos(spot.course) * back, y: spot.y - Math.sin(spot.course) * back };
      if (W.overlap(s).depth || c.kind === 'foiler' && pierced(id, s)) return false;
      // Nor may a foil begin down in the bed.
      const a = P.axes(s.theta);
      if (!shore && c.kind === 'foiler' && low(id).some(([x, y, z]) => s.heave + y < land.heightAt(s.x + x * a.fx + z * a.rx, s.y + x * a.fy + z * a.ry) + .1)) return false;
      for (const f of [-.5, 0, .5]) if (-land.heightAt(s.x + a.fx * f * c.length, s.y + a.fy * f * c.length) < draught(c) + (shore ? -.4 * (back === 0) : .3)) return false;
    }
    return true;
  }
  // The first place in the chart where this boat can meet this kind of thing so.
  function find(id, kind, way, gap = .5, run = 5) {
    let tries = 0;
    for (const face of faces(kind)) {
      if (tries++ > 900) break;
      const spot = lay(id, face, way, gap); if (free(id, spot, kind, run)) return { ...spot, face };
    }
    return null;
  }
  const helm = { control: BARE };
  function run(id, spot, speed, { seconds = 4, state, control = BARE, dt = 1 / 60, wind, every = 1, others } = {}) {
    const c = B.get(id), env = { ...CALM, ...wind, boatId: id }, vx = Math.cos(spot.course) * speed, vy = Math.sin(spot.course) * speed;
    const s = state || sim.createBoat(id, { x: spot.x, y: spot.y, theta: spot.theta, vx, vy }, env);
    const out = { deep: 0, what: null, part: null, high: -Infinity, fast: 0, jerk: 0, back: 0, shake: 0, touched: false, broke: false };
    const n = Math.round(seconds / dt), m = c.mass * (s.massScale || 1), n0 = spot.face?.n || [0, 0]; let was = [s.vx, s.vy], wasZ = s.heaveVelocity;
    for (let i = 1; i <= n; i++) {
      sim.stepBoat(s, typeof control === 'function' ? control(s, i * dt) : control, env, dt);
      if (![s.x, s.y, s.heave, s.vx, s.vy, s.heel, s.pitch, s.omega].every(Number.isFinite)) { out.broke = true; break; }
      const touching = !!(s.ground?.contact || s.ground?.dockId), jolt = Math.hypot(s.vx - was[0], s.vy - was[1], s.heaveVelocity - wasZ) / dt / 9.81;
      out.touched ||= touching; out.high = Math.max(out.high, s.heave); out.fast = Math.max(out.fast, Math.hypot(s.vx, s.vy)); out.jerk = Math.max(out.jerk, jolt);
      out.back = Math.max(out.back, s.vx * n0[0] + s.vy * n0[1]);
      if (i > n - 1 / dt) out.shake = Math.max(out.shake, jolt);
      was = [s.vx, s.vy]; wasZ = s.heaveVelocity;
      if (i % every === 0) { const o = W.overlap(s); if (o.depth > out.deep) Object.assign(out, { deep: o.depth, what: o.what, part: o.part, when: i * dt }); }
    }
    const last = W.overlap(s); out.left = last.depth; out.leftIn = last.what; out.lift = out.high - calmHeave(id); out.heel = s.heel / D; out.state = s; out.speed = Math.hypot(s.vx, s.vy); return out;
  }
  // The same boat with the same push in open water. What she does there by
  // herself is no fault of the thing she meets.
  const alone = new Map();
  function open(id, way, speed, seconds) {
    const key = [id, way, speed, seconds].join(); if (alone.has(key)) return alone.get(key);
    const theta = way === 'astern' ? Math.PI : way === 'sideways' ? Math.PI / 2 : 0;
    const { state, ...out } = run(id, { x: 0, y: -9000, course: 0, theta }, speed, { seconds, every: 1e9 }); alone.set(key, out); return out;
  }
  return { faces, lay, find, free, run, open, calmHeave, CALM, BARE, WAYS, KNOT };
}
module.exports = { bumper, CALM, BARE, WAYS, KNOT };
