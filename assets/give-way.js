/* "Du skal vige": when the player must keep clear of another boat by the racing
 * rules (race-rules.js), one short line says of whom and why, and an arrow
 * stands over that boat while it lasts. The same for computer boats and other
 * sailors, and for every sailing boat: it reads only positions, the wind and
 * the boats' lengths. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./race-rules.js'));
  else root.TackGiveWay = factory(root.TackRaceRules);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Rules) {
  'use strict';
  const D = Math.PI / 180, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Told as soon as the rules see her short of room within SOON seconds, no
  // further off than FAR of the longer boat's lengths, with EXTRA lengths of
  // room asked so that it comes in good time, and shown HOLD seconds after.
  const SOON = 10, FAR = 8, EXTRA = .25, HOLD = 1.5;
  // Why, in a few words, with the other boat by name.
  const WHY = {
    '10': name => `${name} er på styrbord halse, du på bagbord`,
    '11': () => 'du ligger til luv',
    '12': () => 'du ligger klart agter',
    '13': () => 'du er i gang med at vende',
    '18': name => `${name} har ret til plads ved mærket`
  };
  const DO = { luff: 'Luf op', 'bear-away': 'Fald af', tack: 'Vend', slow: 'Sæt farten ned' };

  // A boat as the rules read her. From head to wind until close hauled she is
  // tacking (rule 13), as the computer boats' umpire reads her (rivals.js).
  function pose(s, length, windFrom) {
    const heading = s.theta ?? Math.atan2(s.vy || 0, s.vx || 0);
    return { x: s.x, y: s.y, vx: s.vx || 0, vy: s.vy || 0, heading, length,
      tacking: Math.abs(wrap(heading - windFrom)) < 30 * D, boomSide: (s.boom || 0) > 0 ? 'starboard' : 'port' };
  }

  /* The boat the player must keep clear of soonest, or null.
   * me: { state, length }; others: [{ id, name, state, length }];
   * ctx: { windFrom, marks?: [{ x, y }] }. */
  function advice(me, others, { windFrom, marks = [] }) {
    const a = pose(me.state, me.length, windFrom);
    let best = null;
    for (const o of others) {
      const big = Math.max(me.length, o.length), distance = Math.hypot(o.state.x - a.x, o.state.y - a.y);
      if (distance > big * FAR) continue;
      // By a mark rule 18 may apply: the nearest one within reach of both.
      // The marks of the start and finish lines are not rounded: no mark-room there.
      const mark = marks.filter(m => !/^(start|finish)/.test(m.role || '') && Math.hypot(m.x - a.x, m.y - a.y) < big * 5)
        .sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))[0];
      const ruling = Rules.rightOfWay(a, pose(o.state, o.length, windFrom), { windFrom, mark, extra: EXTRA });
      if (ruling.keepClear !== 'a' || ruling.action === 'hold') continue;
      const time = ruling.closest?.time ?? 0;
      // Close by, it is now, however the tracks run on.
      if (time > SOON && distance > big * 1.5) continue;
      if (!best || time < best.time) best = { id: o.id, name: o.name, rule: ruling.rule, action: ruling.action, time, distance };
    }
    if (!best) return null;
    const name = best.name || 'den anden båd', why = WHY[best.rule]?.(name), act = DO[best.action];
    best.text = `Vig for ${name}: ${why ? why + ' ' : ''}(regel ${best.rule}).${act ? ' ' + act + '.' : ''}`;
    return best;
  }

  // In the game: the line and the arrow, worked out four times a second.
  let line = null, arrow = null, shown = null, until = 0, next = 0, seen = null;
  function ensureLine() {
    if (line || typeof document === 'undefined') return line;
    const style = document.createElement('style');
    style.textContent = '#giveWay{position:fixed;left:50%;top:24px;transform:translateX(-50%);z-index:6;pointer-events:none;display:flex;align-items:center;gap:9px;' +
      'padding:8px 14px;border-radius:9px;background:rgba(10,33,40,.86);color:#f6f2e9;font-size:13px;max-width:min(620px,92vw);box-shadow:0 6px 24px #05232b30}' +
      '#giveWay i{width:9px;height:9px;border-radius:50%;background:#f0883e;flex-shrink:0;box-shadow:0 0 0 4px #f0883e33}#giveWay b{font-weight:650}' +
      '@media(max-width:700px){#giveWay{top:184px;left:12px;transform:none;max-width:calc(100vw - 84px);font-size:11px}}';
    document.head.append(style);
    line = document.createElement('div'); line.id = 'giveWay'; line.setAttribute('role', 'status'); line.hidden = true;
    line.innerHTML = '<i></i><span></span>';
    document.body.append(line);
    return line;
  }
  function makeArrow(world) {
    const T = world.T, group = new T.Group();
    const material = new T.MeshBasicMaterial({ color: '#f0883e', depthTest: false, transparent: true, opacity: .95, toneMapped: false });
    const head = new T.Mesh(new T.ConeGeometry(.55, 1.1, 18), material); head.rotation.x = Math.PI; head.position.y = .55;
    const shaft = new T.Mesh(new T.CylinderGeometry(.18, .18, .9, 12), material); shaft.position.y = 1.5;
    for (const m of [head, shaft]) { m.renderOrder = 9; group.add(m); }
    group.visible = false;
    return group;
  }
  function hide() {
    if (line) line.hidden = true;
    if (arrow) arrow.visible = false;
    shown = null;
  }
  // The other boats about the player, and their names.
  function fleetNow() {
    const live = globalThis.FriVindLobby?.fleet;
    return live?.inWorld ? live : globalThis.TackRivalView?.fleet ?? null;
  }
  // A fault in the help never stops the game: it is logged once and hidden.
  let failed = false;
  function update(world, state, env, opts) {
    if (failed) return null;
    try { return draw(world, state, env, opts); } catch (error) {
      failed = true; hide();
      globalThis.TackCrashLog?.record('contained', error.message, { part: 'Du skal vige' });
      return null;
    }
  }
  function draw(world, state, env, { now = performance.now() / 1000, course = null } = {}) {
    const Sim = globalThis.TackSimulation, fleet = fleetNow();
    const profile = state && Sim?.profiles.get(state.boatId);
    if (!world || !fleet || !profile || profile.kind === 'motor' && !profile.sailboard || state.ashore || state.capsized || globalThis.TackAirMode?.active) { hide(); return null; }
    if (now >= next) {
      next = now + .25;
      const wind = Sim.physics.windForState(state, env), windFrom = Math.atan2(-wind.vy, -wind.vx);
      const others = [];
      for (const [id, s] of fleet.boats) {
        const p = Sim.profiles.get(s.boatId);
        if (!p || p.kind === 'motor' && !p.sailboard) continue;
        others.push({ id, state: s, length: p.length, name: fleet.players?.find(q => q.id === id)?.name });
      }
      // Only the mark she is sailing for now can give mark-room.
      const active = new Set(course?.phase === 'racing' && typeof course.activeBuoyIds === 'function' ? course.activeBuoyIds() : []);
      const marks = (course?.model?.buoys || []).filter(b => active.has(b.id));
      const found = advice({ state, length: profile.length }, others, { windFrom, marks });
      if (found) { seen = found; until = now + HOLD; }
    }
    if (!seen || now > until || !fleet.boats.has(seen.id)) { hide(); seen = null; return null; }
    if (ensureLine()) {
      if (shown?.text !== seen.text) line.lastChild.textContent = seen.text;
      line.hidden = false;
    }
    if (!arrow) arrow = makeArrow(world);
    if (arrow.parent !== world.scene) world.scene.add(arrow);
    const s = fleet.boats.get(seen.id), mast = world.modelFor?.(s.boatId)?.mastHeight ?? 6;
    const distance = Math.hypot(s.x - state.x, s.y - state.y);
    // Over her mast, bobbing, and big enough to see from afar. Close by the
    // mast top is out of the picture: the arrow comes down to half the mast.
    const top = mast * (.5 + .5 * clamp((distance - 6) / 9, 0, 1)) + .8;
    arrow.position.set(s.x, top + .25 * Math.sin(now * 5), -s.y);
    arrow.scale.setScalar(clamp(distance / 22, 1, 4));
    arrow.visible = true;
    shown = seen;
    return seen;
  }

  return { advice, update, hide, pose, WHY, DO, get shown() { return shown; } };
});
