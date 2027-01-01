/* The racing rules a computer boat keeps, from Kapsejladsreglerne 2025-2028
 * (Dansk Sejlunion, World Sailing's rules in Danish). Pure functions: they read
 * positions, headings, speeds and hull lengths and say who keeps clear, why,
 * and what to do. Nothing here knows a boat by name, and nothing draws.
 * The rules in plain words, with what is simplified: docs/KAPSEJLADSREGLER.md.
 *
 * Units and directions as the simulation uses them: metres, seconds, x east,
 * y north, angles in radians measured from x towards y. heading is where the
 * bow points; windFrom is the direction the wind comes from (pointing into it). */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.TackRaceRules = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const D = Math.PI / 180;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const finite = (v, or) => Number.isFinite(v) ? v : or;

  // Distances in hull lengths; the rules name only the zone (three lengths) and
  // rule 17 (two). The rest is how much room the game counts as "keeping clear".
  const RULE = {
    zoneLengths: 3,          // the zone round a mark (definition Zone)
    properCourseLengths: 2,  // rule 17
    crossClear: .5,          // extra room when crossing, in lengths of the larger boat
    sideClear: .5,           // room between overlapped boats, same unit
    horizon: 20,             // s: how far ahead the closest approach is looked for
    obvious: 2.5,            // s: when it is obvious the other is not keeping clear (rule 14)
    closeHauled: 90 * D,     // closer to the wind than this a boat is beating ("på kryds")
    running: 175 * D,        // further off than this the lee side is where the boom is
    lastMinute: 60,          // s before the start: rules 30.1-30.4
    warning: 300             // s from the warning signal to the start (rule 26: 5-4-1-0)
  };

  const lengthOf = b => Math.max(.5, finite(b.length, 4));
  const dirOf = b => [Math.cos(b.heading), Math.sin(b.heading)];
  const velocityOf = b => Number.isFinite(b.vx) && Number.isFinite(b.vy) ? [b.vx, b.vy]
    : dirOf(b).map(k => k * finite(b.speed, 0));
  // Bow and stern from the middle of the hull.
  const ends = b => { const [cx, cy] = dirOf(b), h = lengthOf(b) / 2;
    return { bow: [b.x + cx * h, b.y + cy * h], stern: [b.x - cx * h, b.y - cy * h] }; };

  // Angle off the wind, signed: positive when the wind comes over the port side.
  const windAngle = (b, windFrom) => wrap(windFrom - b.heading);

  /* Definition Halse: the tack is the windward side. Running dead downwind the
   * lee side is where the mainsail is (boomSide). Head to wind she has none. */
  function tackOf(b, windFrom) {
    if (b.tack === 'port' || b.tack === 'starboard') return b.tack;
    const r = windAngle(b, windFrom);
    if (Math.abs(r) > RULE.running && (b.boomSide === 'port' || b.boomSide === 'starboard'))
      return b.boomSide === 'port' ? 'starboard' : 'port';
    if (Math.abs(r) < 1e-9) return null;
    return r > 0 ? 'port' : 'starboard';
  }

  // Definition Klar agter: wholly behind a line abeam from the other's stern.
  function clearAstern(b, of) {
    const [cx, cy] = dirOf(of), s = ends(of).stern, e = ends(b);
    const behind = p => (p[0] - s[0]) * cx + (p[1] - s[1]) * cy < 0;
    return behind(e.bow) && behind(e.stern);
  }
  const overlapped = (a, b) => !clearAstern(a, b) && !clearAstern(b, a);

  // Which side of a the other boat is on: 1 port, -1 starboard.
  const sideOf = (a, b) => { const [cx, cy] = dirOf(a);
    return Math.sign(cx * (b.y - a.y) - cy * (b.x - a.x)) || 1; };
  // Turning to port (left) is a luff on port tack and bearing away on starboard.
  const turnWord = (tack, left) => (tack === 'port') === left ? 'luff' : 'bear-away';

  // Closest approach of the two middles within the horizon.
  function closest(a, b) {
    const va = velocityOf(a), vb = velocityOf(b);
    const dx = b.x - a.x, dy = b.y - a.y, ux = vb[0] - va[0], uy = vb[1] - va[1];
    const uu = ux * ux + uy * uy;
    const t = uu < 1e-9 ? 0 : clamp(-(dx * ux + dy * uy) / uu, 0, RULE.horizon);
    return { distance: Math.hypot(dx + ux * t, dy + uy * t), time: t };
  }

  // Where the two tracks cross, and how long each needs to get there.
  function crossing(a, b) {
    const [ax, ay] = dirOf(a), [bx, by] = dirOf(b), den = ax * by - ay * bx;
    if (Math.abs(den) < 1e-6) return null;
    const dx = b.x - a.x, dy = b.y - a.y;
    const sa = (dx * by - dy * bx) / den, sb = (dx * ay - dy * ax) / den;
    const ta = sa / Math.max(.3, finite(a.speed, Math.hypot(...velocityOf(a))));
    const tb = sb / Math.max(.3, finite(b.speed, Math.hypot(...velocityOf(b))));
    return { a: sa, b: sb, ta, tb };
  }

  const inZone = (b, mark, radius) => Math.hypot(b.x - mark.x, b.y - mark.y) - lengthOf(b) / 2 < radius;
  const heads = (b, mark) => { const v = velocityOf(b);
    return v[0] * (mark.x - b.x) + v[1] * (mark.y - b.y) >= 0; };

  /* Rule 18: does it apply between them, and who is entitled to mark-room now.
   * The entitlement is fixed when the first boat reaches the zone (18.2(a));
   * call markRoomAtZone then, keep its answer and pass it back as ctx.markRoom. */
  function markRoomAtZone(a, b, ctx) {
    const mark = ctx && ctx.mark;
    if (!mark) return { applies: false, to: null };
    const da = Math.hypot(a.x - mark.x, a.y - mark.y), db = Math.hypot(b.x - mark.x, b.y - mark.y);
    const radius = Number.isFinite(mark.zoneR) ? mark.zoneR
      : (mark.zoneLengths ?? RULE.zoneLengths) * lengthOf(da <= db ? a : b);
    const za = inZone(a, mark, radius), zb = inZone(b, mark, radius);
    if (!za && !zb) return { applies: false, to: null, radius };
    const ta = tackOf(a, ctx.windFrom), tb = tackOf(b, ctx.windFrom);
    const beat = x => Math.abs(windAngle(x, ctx.windFrom)) < RULE.closeHauled;
    // 18.1(a)(1): not between boats on opposite tacks that are beating.
    if (ta && tb && ta !== tb && beat(a) && beat(b)) return { applies: false, to: null, radius, why: '18.1(a)(1)' };
    // 18.1(a)(3): not between one going to the mark and one leaving it.
    if (heads(a, mark) !== heads(b, mark)) return { applies: false, to: null, radius, why: '18.1(a)(3)' };
    let to;
    if (overlapped(a, b)) to = da <= db ? 'a' : 'b';      // 18.2(a)(1): outside gives inside room
    else if (za !== zb) to = za ? 'a' : 'b';               // 18.2(a)(2): the one not yet in the zone gives
    else to = clearAstern(b, a) ? 'a' : 'b';               // both in the zone: the one clear ahead
    return { applies: true, to, radius };
  }

  /* Who keeps clear of whom, by Part 2, and what the boat that must act does.
   * a, b: { x, y, heading, speed (or vx, vy), length, tack?, tacking?, boomSide?,
   *         overlapFrom?: 'astern' } (overlapFrom: this boat got her leeward
   *         overlap from clear astern, kept by the caller, for rule 17).
   * ctx: { windFrom, mark?: { x, y, zoneR? }, markRoom?: 'a'|'b'|null, phase? }.
   * Returns { keepClear, rule, action, margin, markRoom, limit, rowAction }:
   * keepClear the boat that must act ('a', 'b' or null), rule the rule that
   * says so, action what she does ('hold' when she is clear already), margin in
   * metres (negative: she must act now), rowAction what the other does. */
  function rightOfWay(a, b, ctx) {
    ctx = ctx || {};
    const wind = finite(ctx.windFrom, 0), pair = { a, b }, other = k => k === 'a' ? 'b' : 'a';
    const ta = tackOf(a, wind), tb = tackOf(b, wind);
    const turning = { a: !!a.tacking || ta === null, b: !!b.tacking || tb === null };
    const big = Math.max(lengthOf(a), lengthOf(b));
    const over = overlapped(a, b);
    let keep = null, rule = null;

    // Section A.
    if (turning.a || turning.b) {
      rule = '13';
      if (turning.a && turning.b) {
        // Both tacking: the one on the other's port side, or astern, keeps clear.
        keep = clearAstern(a, b) ? 'a' : clearAstern(b, a) ? 'b' : sideOf(b, a) > 0 ? 'a' : 'b';
      } else keep = turning.a ? 'a' : 'b';
    } else if (ta !== tb) { rule = '10'; keep = ta === 'port' ? 'a' : 'b'; }
    else if (over) {
      rule = '11';
      // b is on a's lee side when she is to port of a starboard-tack a.
      const bLee = (sideOf(a, b) > 0) === (ta === 'starboard');
      keep = bLee ? 'a' : 'b';
    } else { rule = '12'; keep = clearAstern(a, b) ? 'a' : 'b'; }
    const sectionA = { keepClear: keep, rule };

    // Section C, rule 18: the boat that must give mark-room acts for it.
    const zone = markRoomAtZone(a, b, { ...ctx, windFrom: wind });
    let markRoom = null;
    if (zone.applies) {
      markRoom = ctx.markRoom === 'a' || ctx.markRoom === 'b' ? ctx.markRoom : zone.to;
      // 18.2(b): it ends when the entitled boat passes head to wind.
      if (markRoom && turning[markRoom]) markRoom = null;
      if (markRoom) { keep = other(markRoom); rule = '18'; }
    }

    const k = pair[keep], r = pair[other(keep)], ktack = keep === 'a' ? ta : tb;
    const near = closest(k, r);
    // A helm that keeps clear in good time asks for more room (ctx.extra,
    // lengths of the larger boat); the umpire asks for none.
    const need = (over ? RULE.sideClear : (lengthOf(k) + lengthOf(r)) / (2 * big) + RULE.crossClear) * big + Math.max(0, finite(ctx.extra, 0)) * big;
    const margin = near.distance - need;
    let action = 'hold';
    if (margin < 0) action = actionFor(rule, k, r, ktack, wind, over);

    // Rule 17: a leeward boat that came from clear astern within two lengths
    // must not sail above her proper course.
    let limit = null;
    if (rule === '11') {
      const lee = other(keep), L = pair[lee];
      if (L.overlapFrom === 'astern' && Math.hypot(a.x - b.x, a.y - b.y) <= RULE.properCourseLengths * lengthOf(L))
        limit = { boat: lee, rule: '17', text: 'ikke højere end rigtig kurs' };
    }

    // Rules 14 and 16: the right-of-way boat holds her course, but turns away
    // once it is obvious that the other is not keeping clear.
    let rowAction = 'hold';
    if (margin < -.25 * need && near.time < RULE.obvious) {
      const rtack = keep === 'a' ? tb : ta, left = sideOf(r, k) < 0;
      rowAction = rtack ? turnWord(rtack, left) : 'slow';
    }
    return { keepClear: keep, rule, action, margin, markRoom, limit, rowAction, sectionA,
      overlap: over, tacks: { a: ta, b: tb }, closest: near };
  }

  // What the boat keeping clear does when she is not clear already.
  function actionFor(rule, k, r, tack, wind, over) {
    if (rule === '13') return 'slow';
    if (!tack) return 'slow';
    const beating = Math.abs(windAngle(k, wind)) < RULE.closeHauled;
    if (rule === '10') {
      const cross = crossing(k, r);
      // She would get there first but not by enough: on the beat a tack
      // (lee-bow); otherwise pass astern of the other.
      if (beating && cross && cross.ta >= 0 && cross.ta < cross.tb) return 'tack';
      const s = ends(r).stern, [cx, cy] = dirOf(k);
      const left = cx * (s[1] - k.y) - cy * (s[0] - k.x) > 0;
      return turnWord(tack, left);
    }
    if (rule === '11') return 'luff';                       // away from the leeward boat
    if (rule === '12') {
      // Close behind and faster: go round on the side she is on already.
      const lateral = Math.abs((r.x - k.x) * -Math.sin(k.heading) + (r.y - k.y) * Math.cos(k.heading));
      if (lateral < .3 * lengthOf(r) || finite(k.speed, 0) <= finite(r.speed, 0) + .1) return 'slow';
      return turnWord(tack, sideOf(k, r) < 0);
    }
    if (rule === '18') {
      // Giving room: outside, turn away from the inside boat; astern, slow.
      if (!over) return 'slow';
      return turnWord(tack, sideOf(k, r) < 0);
    }
    return 'slow';
  }

  /* Rule 26, system 5-4-1-0, and rules 29-30 at the line.
   * t: seconds since the warning signal (5 minutes before the start).
   * opts: { boat, line: { a: {x,y}, b: {x,y} }, firstMark: {x,y}, flag: 'P'|'I'|'Z'|'U'|'black',
   *         prev: the last answer for this boat }. Without a boat only the
   * signals are given. */
  function startSignal(t, opts) {
    opts = opts || {};
    t = finite(t, 0);
    const start = RULE.warning, secondsToGo = Math.max(0, start - t);
    const phase = t < 0 ? 'before' : t < 60 ? 'warning' : t < start - RULE.lastMinute ? 'preparatory'
      : t < start ? 'one-minute' : 'racing';
    const signal = t < 0 ? null : t < 60 ? 'varsel' : t < start - RULE.lastMinute ? 'klar'
      : t < start ? 'et-minut' : 'start';
    const out = { phase, signal, secondsToGo, ocs: false, started: false, mustRoundEnds: false, flagPenalty: null };
    const { boat, line, firstMark, flag = 'P' } = opts, prev = opts.prev || {};
    if (!boat || !line) return out;
    out.started = !!prev.started; out.mustRoundEnds = !!prev.mustRoundEnds; out.ocs = !!prev.ocs;
    out.flagPenalty = prev.flagPenalty || null;
    if (out.started) return out;

    // The course side is the side of the line the first mark is on.
    const lx = line.b.x - line.a.x, ly = line.b.y - line.a.y, len = Math.hypot(lx, ly) || 1;
    let nx = -ly / len, ny = lx / len;
    if (firstMark && (firstMark.x - line.a.x) * nx + (firstMark.y - line.a.y) * ny < 0) { nx = -nx; ny = -ny; }
    const e = ends(boat), side = p => (p[0] - line.a.x) * nx + (p[1] - line.a.y) * ny;
    const along = p => ((p[0] - line.a.x) * lx + (p[1] - line.a.y) * ly) / len;
    const over = Math.max(side(e.bow), side(e.stern)) > 0, wholly = !over;
    const between = p => along(p) >= 0 && along(p) <= len;
    const lastMinute = t >= start - RULE.lastMinute && t < start;

    if (lastMinute && over && flag === 'I') out.mustRoundEnds = true;          // 30.1
    if (lastMinute && firstMark && ['Z', 'U', 'black'].includes(flag) && !out.flagPenalty
      && inTriangle([boat.x, boat.y], [line.a.x, line.a.y], [line.b.x, line.b.y], [firstMark.x, firstMark.y]))
      out.flagPenalty = { Z: '20 % pointstraf (30.2)', U: 'diskvalificeret (30.3)', black: 'diskvalificeret, også ved omstart (30.4)' }[flag];

    if (phase === 'racing') {
      if (prev.phase && prev.phase !== 'racing' && over) out.ocs = true;      // 29.1: over at the signal
      if (out.mustRoundEnds && wholly && !between(e.bow)) out.mustRoundEnds = false; // round an end
      if (out.ocs && wholly) out.ocs = false;                                 // back wholly behind
      // Definition Starte: from wholly on the pre-start side, across the line.
      if (!out.ocs && !out.mustRoundEnds && prev.wholly && over && between(e.bow)) out.started = true;
    }
    out.wholly = wholly;
    return out;
  }

  function inTriangle(p, a, b, c) {
    const s = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
    const d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  }

  /* Rule 44: the penalty a boat takes at once.
   * event: { rules: ['10'] or rule: '31', injury?, advantage? }.
   * Part 2 (rules 10-24): two turns; rule 31 (touching a mark): one; both in
   * one incident: only the two (44.1(a)). Serious damage or injury, or a
   * significant advantage despite the turns: retire (44.1(b)). Each turn holds
   * one tack and one gybe, all in the same direction, clear of other boats (44.2). */
  function penalty(event) {
    event = event || {};
    const rules = (event.rules || (event.rule != null ? [event.rule] : [])).map(String);
    const part2 = rules.some(r => { const n = parseInt(r, 10); return n >= 10 && n <= 24; });
    const mark = rules.includes('31');
    if (event.injury || event.damage || event.advantage)
      return { turns: 0, retire: true, rule: '44.1(b)', each: null, text: 'udgå' };
    const turns = part2 ? 2 : mark ? 1 : 0;
    return { turns, retire: false, rule: turns ? '44.2' : null, each: turns ? ['tack', 'gybe'] : null,
      sameDirection: true, text: turns === 2 ? 'to-rundestraf' : turns === 1 ? 'en-rundestraf' : 'ingen straf' };
  }

  return { rightOfWay, startSignal, penalty, markRoomAtZone, tackOf, overlapped, clearAstern, RULE };
});
