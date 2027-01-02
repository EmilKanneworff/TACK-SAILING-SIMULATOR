/* The helm of a computer boat. It gives only what a player gives: rudder, sheet,
 * weight, reef and the extra sail. What a boat can do it finds by sailing her
 * (calibrate), and it trims from her own boom limits, so a new boat needs no
 * numbers of her own here. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(require('./race-rules.js'));
  } else root.TackRivalHelm = factory(root.TackRaceRules);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Rules) {
  'use strict';
  const ME = 'me';
  const D = Math.PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  // The levels differ in trim, choice of route and reaction. None sails faster
  // than her boat can.
  const LEVELS = {
    // sheet: how far off the sheet she likes; think: seconds between decisions;
    // over: how far past the layline she sails; wander: heading error;
    // corridor: how far to the side she goes before turning back, as a share
    // of the leg; shifts: whether she turns with the wind shifts.
    easy: { sheet: .2, think: 2.4, over: 14 * D, wander: 6 * D, corridor: .38, shifts: false },
    medium: { sheet: .11, think: 1.1, over: 8 * D, wander: 3 * D, corridor: .55, shifts: false },
    hard: { sheet: 0, think: .25, over: 1.5 * D, wander: 0, corridor: .28, shifts: true }
  };

  // Before she has sailed: ordinary angles to the wind, track over the ground.
  const guess = c => ({ up: c.kind === 'foiler' ? 55 * D : 46 * D, upTrack: c.kind === 'foiler' ? 58 * D : 51 * D,
    down: c.kind === 'foiler' ? 140 * D : 155 * D, downTrack: c.kind === 'foiler' ? 138 * D : 155 * D,
    upSpeed: 1.5, attack: 16 * D });
  // Numbers kept from an earlier race are only used when every one is a sane
  // angle or speed: an old or broken copy is measured again instead.
  const ANGLES = ['up', 'upTrack', 'down', 'downTrack'];
  const usable = n => !!n && typeof n === 'object' && ANGLES.every(k => Number.isFinite(n[k]) && n[k] > 0 && n[k] <= Math.PI)
    && Number.isFinite(n.attack) && n.attack > 0 && n.attack < Math.PI / 2 && Number.isFinite(n.upSpeed) && n.upSpeed > 0 && n.upSpeed < 40;

  // Sheet for the apparent wind: the boom a sail's angle of attack inside it.
  function sheetFor(c, awa, tws, attack) {
    const flat = attack - 1.5 * D * Math.max(0, tws - 8);
    const opening = clamp(Math.abs(awa) - Math.max(6 * D, flat), c.boomMin, c.boomMax);
    return (c.boomMax - opening) / Math.max(1e-6, c.boomMax - c.boomMin);
  }

  const reefFor = tws => tws >= 13 ? 2 : tws >= 10 ? 1 : 0;

  // Downwind sail she carries, if any: the one her own definition lists.
  const extraOf = c => Object.keys(c.extraSails || {}).find(type => /spinnaker|gennaker/.test(type)) || null;

  function controls(P, c, s, env, order) {
    const wind = P.windForState(s, env), awa = wind.awa ?? 0, tws = wind.tws ?? env.speed;
    const twa = Math.abs(wind.twa ?? 0);
    const sheet = clamp(order.sheet ?? sheetFor(c, awa, tws, order.attack) + (order.bias || 0), 0, 1);
    const heel = Math.abs(wrap(s.heel || 0));
    // To windward with the sail pulling, out; in light air and downwind, in.
    const pose = tws < 3.5 || heel < 5 * D && twa > 100 * D ? 1 : heel > 14 * D || tws > 6 ? 3 : 2;
    const extra = extraOf(c);
    const out = {
      steer: order.steer, steerDigital: false, trim: clamp((sheet - s.sheet) * 5, -1, 1), sheetTarget: sheet,
      trimFast: true, trimKey: 0, crewPose: pose, crew: P.windwardCrewSide(wind) || 0,
      difficulty: env.difficulty, ironsHelp: !!env.ironsHelp, helmHold: false, controlRate: env.controlRate,
      controlSensitivity: env.controlSensitivity, motionDamping: env.motionDamping,
      spinnaker: !!extra && !order.noExtra && twa > 115 * D && tws < 11 && !s.capsized, downwindType: extra || 'spinnaker',
      rig: { reef: reefFor(tws) }
    };
    return out;
  }

  function steerTo(s, heading) {
    const forward = s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta);
    const steer = clamp(-wrap(heading - s.theta) * 2.2 + (s.omega || 0) * .9, -1, 1);
    // Going astern the rudder works the other way round.
    return forward < -.25 ? -steer : steer;
  }

  /* What the boat does in this wind: sail her in flat water at a few angles and
   * keep the best. Done a few steps at a time, so nothing waits for it. */
  function calibrate({ sim, boatId, env }) {
    const P = sim.physics, c = sim.profiles.get(boatId), tws = Math.max(2, env.speed || 6);
    const field = { ...env, boatId, direction: 0, gusts: 0, waveHeight: 0, chop: 0, waves: 0, shelter: false,
      autoRecovery: true, difficulty: 'easy', rain: 0, current: 0, currentSpeed: 0 };
    const dt = 1 / 30, settle = 24, measure = 6, result = guess(c);
    const wide = c.kind === 'foiler';
    const up = (wide ? [46, 53, 60] : [36, 41, 47]).map(a => ({ twa: a * D, attack: 16 * D, key: 'up' }));
    const down = (wide ? [125, 140, 155] : [140, 158, 176]).map(a => ({ twa: a * D, attack: 16 * D, key: 'down' }));
    const trials = [...up, ...down], best = {};
    let trial = 0, state = null, step = 0, sumX = 0, sumY = 0, attacks = false;
    const wind = Math.PI / 2; // blowing from the north, seen as a heading
    function begin() {
      const t = trials[trial], theta = wind - t.twa;
      const speed = Math.min(8, tws * (wide ? .9 : .4));
      state = sim.createBoat(boatId, { x: 0, y: -13000, theta, vx: speed * Math.cos(theta), vy: speed * Math.sin(theta),
        sheet: t.key === 'up' ? .85 : .2, crewPose: 2, crewSide: -1 }, field);
      step = 0; sumX = 0; sumY = 0;
    }
    function finish() {
      const t = trials[trial], n = Math.round(measure / dt), x = sumX / n, y = sumY / n;
      const speed = Math.hypot(x, y), track = Math.abs(wrap(Math.atan2(y, x) - wind));
      const vmg = (t.key === 'up' ? 1 : -1) * y;
      if (!state.capsized && Number.isFinite(vmg) && (!best[t.key] || vmg > best[t.key].vmg)) best[t.key] = { vmg, twa: t.twa, attack: t.attack, track, speed };
      trial++;
      // With the best angle found, try two other sail angles there.
      if (trial === trials.length && !attacks && best.up) {
        attacks = true;
        for (const a of [11, 22]) trials.push({ twa: best.up.twa, attack: a * D, key: 'up' });
      }
      state = null;
    }
    return {
      get done() { return trial >= trials.length; },
      // Returns true when all is measured.
      run(steps) {
        while (steps > 0 && trial < trials.length) {
          if (!state) begin();
          const t = trials[trial], theta = wind - t.twa;
          const order = { steer: steerTo(state, theta), attack: t.attack, noExtra: t.key === 'up' };
          sim.stepBoat(state, controls(P, c, state, field, order), field, dt, { waitForWind: false });
          step++; steps--;
          if (step > settle / dt) { sumX += state.vx; sumY += state.vy; }
          if (step >= (settle + measure) / dt) finish();
        }
        return trial >= trials.length;
      },
      result() {
        if (best.up && best.up.vmg > .1) // Waves and gusts stall a pinched boat, so she is sailed a little freer.
        Object.assign(result, { up: best.up.twa + 5 * D, upTrack: clamp(best.up.track, best.up.twa, best.up.twa + 14 * D) + 5 * D, upSpeed: best.up.speed, attack: best.up.attack });
        if (best.down && best.down.vmg > .1) Object.assign(result, { down: best.down.twa, downTrack: clamp(best.down.track, best.down.twa - 6 * D, best.down.twa + 6 * D) });
        return result;
      }
    };
  }

  // The course as points to sail through, one stretch for every mark.
  function waypoints(model, route, gateChoice) {
    const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y }), scale = (v, n) => ({ x: v.x * n, y: v.y * n });
    const points = [{ ...add(model.startLine.centre, scale(model.axis, 25)) }], ranges = [];
    for (const visit of route) {
      const first = points.length;
      if (visit.kind === 'finish') {
        const { centre, normal } = model.finishLine;
        points.push(add(centre, scale(normal, -20)), { ...add(centre, scale(normal, 30)), reach: 7 });
        ranges.push({ first, last: points.length - 1 });
        continue;
      }
      const gate = visit.kind === 'gate', arc = visit.roundings[gate ? gateChoice % visit.roundings.length : 0];
      const mark = model.buoys.find(buoy => buoy.id === arc.buoyId);
      const radius = gate ? model.gateWidth * .36 : model.roundingRadius * 3.4;
      if (gate) points.push(add(visit, scale(visit.incoming, -radius * 2)), { ...add(visit, scale(visit.incoming, 2)), tight: true });
      else {
        const entry = add(mark, scale({ x: Math.cos(arc.startAngle), y: Math.sin(arc.startAngle) }, radius));
        points.push(add(entry, scale(visit.incoming, -radius)), { ...add(entry, visit.incoming), tight: true });
      }
      for (let i = 1; i <= 5; i++) {
        const angle = arc.startAngle + arc.rotation * (arc.sweep + .35) * i / 5;
        // Near enough is well inside the ring, or she cuts across it and misses.
        points.push({ x: mark.x + Math.cos(angle) * radius, y: mark.y + Math.sin(angle) * radius, tight: true, ring: radius * .7, from: mark });
      }
      ranges.push({ first, last: points.length - 1 });
    }
    return { points, ranges };
  }

  function createHelm({ sim, boatId, course, level = 'medium', seed = 1, numbers, slot = null }) {
    const P = sim.physics, c = sim.profiles.get(boatId), L = LEVELS[level] || LEVELS.medium, terrain = sim.terrain;
    let random = seed * 2654435761 >>> 0;
    const next = () => (random = (random * 1664525 + 1013904223) >>> 0) / 4294967296;
    // Her habits: which side she likes and which buoy of a gate.
    const favourite = next() < .5 ? -1 : 1, gateChoice = next() < .5 ? 0 : 1, phase = next() * 100;
    const { points, ranges } = waypoints(course.model, course.route, gateChoice);
    // Where on the line she goes for: straight ahead of where she lay, so a
    // full fleet does not all make for its middle.
    let lane = null, returning = false, wasReturning = false, spot = null, irons = 0, stalled = 0, held = 0;
    // Turns still owed for a foul: how far round, which way, and since when.
    let owed = 0, round = 0, way = 0, last = 0, since = 0;
    let wide = 1, rounding = -1, know = numbers || guess(c), target = 0, tack = slot?.tack ?? favourite, thought = -Infinity, heading = null;
    let turnedAt = -Infinity, slow = 0, escape = 0, escapeSide = 1, escapeFrom = null, bestDistance = Infinity, progressAt = 0, lastTarget = -1;
    const margin = Math.max(.7, (c.hullDepth || .5) + .9);
    const deep = (x, y) => !terrain || -terrain.heightAt(x, y) > margin;
    // Water all the way for `length` metres on this heading?
    function open(s, angle, length) {
      for (const share of [.2, .45, .7, 1]) if (!deep(s.x + Math.cos(angle) * length * share, s.y + Math.sin(angle) * length * share)) return false;
      return true;
    }
    function deepest(s) {
      let best = null, depth = -Infinity;
      for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8;
        let least = Infinity;
        for (const d of [c.length, c.length * 3, 30]) least = Math.min(least, -terrain.heightAt(s.x + Math.cos(angle) * d, s.y + Math.sin(angle) * d));
        if (least > depth) { depth = least; best = angle; }
      }
      return best;
    }

    // The run at the starting line. With way on and close hauled she must cross
    // between its ends; where neither tack does that, she goes back for a run-up.
    function startAim(s, origin) {
      const { centre, a, b } = course.model.startLine, axis = course.model.axis;
      const width = Math.hypot(b.x - a.x, b.y - a.y), tx = (b.x - a.x) / width, ty = (b.y - a.y) / width;
      const over = (s.x - centre.x) * axis.x + (s.y - centre.y) * axis.y;
      const across = (s.x - centre.x) * tx + (s.y - centre.y) * ty;
      if (lane === null) lane = slot ? slot.lane : clamp(across, -width * .35, width * .35);
      const lateral = across - lane, gate = { x: centre.x + tx * lane, y: centre.y + ty * lane };
      const bearing = Math.atan2(gate.y - s.y, gate.x - s.x);
      const fetching = side => {
        const h = origin + side * know.upTrack, rise = Math.cos(h) * axis.x + Math.sin(h) * axis.y;
        // With a place of her own near an end, she may cross nearly at it.
        return over < 0 && rise > .2 && Math.abs(across - over / rise * (Math.cos(h) * tx + Math.sin(h) * ty)) < width * (slot ? .47 : .4);
      };
      const free = over < 0 && Math.abs(wrap(bearing - origin)) >= know.upTrack;
      const side = fetching(tack) ? tack : fetching(-tack) ? -tack : 0;
      const run = Math.max(30, c.length * 2 + 16, know.upSpeed * 9), h = origin + favourite * know.upTrack;
      const back = { x: gate.x - Math.cos(h) * run, y: gate.y - Math.sin(h) * run };
      if (over > 1 || !free && !side) returning = true;
      if (returning && over < -c.length - 2 && (free || side) &&
          (over < -run * .5 || Math.hypot(s.x - back.x, s.y - back.y) < Math.max(10, c.length * 2))) returning = false;
      if (returning) return back;
      if (side && !(slot && side !== slot.tack && fetching(slot.tack))) tack = side;
      else if (slot && fetching(slot.tack)) tack = slot.tack;
      // Behind the line and able to fetch it: straight across.
      return { x: gate.x, y: gate.y, heading: free ? bearing : origin + tack * know.up };
    }

    // The point she sails for, moved on as she reaches each.
    function aim(s, origin) {
      if (!course.started) return startAim(s, origin);
      target = Math.max(target, 1);
      const range = ranges[course.index];
      if (range) {
        target = Math.max(target, range.first);
        if (target > range.last) target = range.first;
      }
      const point = points[Math.min(target, points.length - 1)];
      const distance = Math.hypot(point.x - s.x, point.y - s.y);
      const plain = point.reach ?? Math.max(point.tight ? 5.5 : 7, c.length * (point.tight ? 1.2 : 1.8), know.upSpeed * (point.tight ? 1.2 : 2));
      const reach = point.ring ? Math.min(plain, Math.max(c.length * .8, point.ring * wide)) : plain;
      // Past it and close by counts too: she does not go back for a point.
      const after = points[Math.min(target + 1, points.length - 1)];
      // On another go she sails right back to the start of the mark first.
      const again = wide > 1 && range && target === range.first;
      const past = !again && distance < reach * 2.5 && (s.x - point.x) * (after.x - point.x) + (s.y - point.y) * (after.y - point.y) > 0;
      // The last point of a mark is held until the course has taken the rounding.
      if ((distance < reach || past) && target < points.length - 1 && !(range && target === range.last)) target++;
      // Round and still not taken: she goes again, wider.
      else if (range && target === range.last && distance < reach) { target = range.first; wide = Math.min(2, wide + .3); }
      const goal = points[Math.min(target, points.length - 1)];
      if (course.index !== rounding) { rounding = course.index; wide = 1; }
      if (wide > 1 && range && target === range.first) {
        // Back farther than the first time, to come in straight.
        const on = points[range.first + 1];
        return { ...goal, x: goal.x + (goal.x - on.x) * (wide - 1), y: goal.y + (goal.y - on.y) * (wide - 1) };
      }
      if (!goal.from || wide === 1) return goal;
      return { ...goal, x: goal.from.x + (goal.x - goal.from.x) * wide, y: goal.from.y + (goal.y - goal.from.y) * wide };
    }

    // The heading she wants for a point, given where the wind comes from.
    function route(s, goal, from, meanFrom, now) {
      if (goal.heading !== undefined) return { heading: goal.heading, beat: 1 };
      const bearing = Math.atan2(goal.y - s.y, goal.x - s.x), distance = Math.hypot(goal.x - s.x, goal.y - s.y);
      const off = wrap(bearing - from), upwind = Math.abs(off) < know.upTrack, down = Math.abs(off) > know.downTrack;
      if (!upwind && !down) return { heading: bearing, beat: 0 };
      const track = upwind ? know.upTrack : know.downTrack, angle = upwind ? know.up : know.down;
      // Which tack: +1 has the wind direction to starboard of the track.
      const side = off >= 0 ? 1 : -1;
      // The layline: the other tack fetches the mark once it lies this far over.
      const other = -tack;
      const past = upwind
        ? wrap(off * other) >= track + (distance > c.length * 4 ? L.over : 0)
        : wrap(off * other) > 0 && Math.abs(off) <= track - (distance > c.length * 4 ? L.over : 0);
      const since = now - turnedAt, patience = Math.max(6, 14 - distance / 20);
      // How far to the side of the line down the wind to the mark she is.
      const across = -Math.sin(meanFrom) * (s.x - goal.x) + Math.cos(meanFrom) * (s.y - goal.y);
      let turn = false;
      if (past) turn = true;
      else if (since > patience && distance > c.length * 6) {
        // Out to her corner, then back towards the middle.
        const width = Math.max(c.length * 8, distance * L.corridor * (side === favourite ? 1 : .7));
        const to = Math.cos(meanFrom + tack * track) * -Math.sin(meanFrom) + Math.sin(meanFrom + tack * track) * Math.cos(meanFrom);
        if (Math.abs(across) > width && across * to > 0) turn = true;
        // A header of some degrees: the other tack now points higher.
        if (L.shifts && upwind && wrap(from - meanFrom) * tack > 7 * D) turn = true;
      }
      if (turn && since > 4) { tack = -tack; turnedAt = now; }
      return { heading: from + tack * angle, beat: upwind ? 1 : 2 };
    }

    // Keep off the buoys: turn away from where one is going to be passed.
    function clearOf(s, want, marks) {
      let turn = 0;
      for (const o of marks) {
        const dx = o.x - s.x, dy = o.y - s.y, distance = Math.hypot(dx, dy), size = c.length / 2;
        if (distance > size * 7) continue;
        const v = Math.max(.5, Math.hypot(s.vx, s.vy)), bearing = wrap(Math.atan2(dy, dx) - want);
        if (Math.abs(bearing) > 110 * D || distance * Math.abs(Math.sin(bearing)) > size * 1.5) continue;
        turn += (bearing > .02 ? -1 : 1) * clamp(1.6 - distance / (size * 5), .25, 1) * 32 * D;
      }
      return want + clamp(turn, -55 * D, 55 * D);
    }

    /* The other boats, by the racing rules (race-rules.js). Where she must keep
     * clear she does what the rules' answer says, in good time; with the right
     * of way she holds her course until it is plain the other will not keep
     * clear. */
    /* In good time: she looks further off and keeps clear before it is close.
     * far: boat lengths at which the rules are read; soon: seconds ahead at which
     * she acts; spare: lengths she keeps once she has begun to keep clear; ahead:
     * seconds her own course is run against the others; keep: the share of her
     * length kept clear of a boat she must keep clear of; extra: lengths more
     * than the rules' own room that she asks of herself. */
    const GOOD = { far: 12, soon: 14, spare: 2, ahead: 8, keep: .6, extra: .5 };
    // At a mark the rules bring the boats close, and there she reckons as near
    // as before: looking far off there she gives way again and again, and stops.
    const CLOSE = { far: 8, soon: 8, spare: 1, ahead: 6, keep: 0, extra: 0 };
    const ROUNDED = new Set(['start', 'start-boat', 'finish']);
    // A hard helm sails as close as the best do and keeps her distance as
    // before: boats that sail alike and look far off meet again at the marks.
    const farOff = level !== 'hard';
    let G = farOff ? GOOD : CLOSE;
    const rooms = new Map(), doing = new Map();
    function sailByRules(s, want, origin, others, mark) {
      const me = asRuled({ ...s, id: ME, length: c.length }, origin);
      let worst = null;
      for (const o of others) {
        const size = (c.length + (o.length ?? c.length)) / 2, distance = Math.hypot(o.x - s.x, o.y - s.y);
        if (distance > size * G.far) { rooms.delete(o.id); continue; }
        const them = asRuled({ ...o, length: o.length ?? c.length }, origin);
        const ctx = { windFrom: origin, mark, extra: G.extra };
        // Rule 18 has a memory: who had room when the first reached the zone.
        if (mark) {
          let held = rooms.get(o.id);
          if (!held || held.visit !== course.index) {
            const zone = Rules.markRoomAtZone(me, them, ctx);
            if (zone.applies) rooms.set(o.id, held = { to: zone.to, visit: course.index });
          }
          if (held?.visit === course.index) ctx.markRoom = held.to;
        }
        const ruling = Rules.rightOfWay(me, them, ctx), mine = ruling.keepClear === 'a';
        let action = mine ? ruling.action : ruling.rowAction;
        const time = ruling.closest?.time ?? 0;
        // Once she has begun to keep clear she goes on until there is a length
        // to spare, or she would swing back towards the other each time.
        const begun = doing.get(o.id);
        if (mine && action === 'hold' && begun && time > 0 && ruling.margin < c.length * G.spare) action = begun;
        if (mine && action !== 'hold') doing.set(o.id, action); else doing.delete(o.id);
        // Boats lengths apart and a while off are left to later.
        if (action === 'hold' || time > G.soon) continue;
        const urgency = time + distance / size;
        if (!worst || urgency < worst.urgency) worst = { them, mine, action, time, size, urgency, distance };
      }
      return worst;
    }

    /* Whatever the rules say, nobody sails into anybody (rule 14), nor into a
     * mark (rule 31). The course she means to steer is run a few seconds ahead
     * against where the others are going, hull against hull. If they would meet,
     * the nearest course that keeps them apart is taken, the sheet let go if
     * need be. */
    const half = c.length / 2;
    // Since when her hull has lain against another's, and the time now.
    let touching = null, clock = 0;
    function room(s, want, ease, origin, others) {
      const near = others.filter(o => Math.hypot(o.x - s.x, o.y - s.y) < c.length * Math.max(10, G.far));
      const marks = course.model.buoys.filter(b => Math.hypot(b.x - s.x, b.y - s.y) < c.length * 5);
      if (!near.length && !marks.length) { touching = null; return { want, ease }; }
      // Hull against hull for more than a moment: the way out is straight away
      // from her, sheet in. Reckoned ahead, every course is then too close, and
      // the least bad one keeps the two of them locked together.
      const against = near.find(o => between(s.x, s.y, Math.cos(s.theta), Math.sin(s.theta), half, o.x, o.y,
        Math.cos(o.theta ?? 0), Math.sin(o.theta ?? 0), (o.length ?? c.length) / 2) < c.beam * .8);
      touching = against ? touching ?? clock : null;
      if (against && clock - touching > 3) {
        let away = Math.atan2(s.y - against.y, s.x - against.x);
        if (Math.abs(wrap(away - origin)) < know.up + 10 * D) away = origin + (wrap(away - origin) >= 0 ? 1 : -1) * (know.up + 20 * D);
        return { want: away, ease: false, acted: true };
      }
      // With the right of way over one she moves only when it is nearly too
      // late, so that the one to keep clear knows where to find her.
      const me = asRuled({ ...s, id: ME, length: c.length }, origin);
      const stands = near.map(o => Rules.rightOfWay(me, asRuled({ ...o, length: o.length ?? c.length }, origin),
        { windFrom: origin }).keepClear === 'b');
      const ahead = G.ahead;
      // Giving way, she goes for the other's stern rather than across her bow.
      let astern = 0;
      for (const [i, o] of near.entries()) {
        if (stands[i]) continue;
        const h = o.theta ?? Math.atan2(o.vy || 0, o.vx || 0), back = (o.length ?? c.length) * 1.5;
        const bearing = Math.atan2(o.y + (o.vy || 0) * 2 - Math.sin(h) * back - s.y, o.x + (o.vx || 0) * 2 - Math.cos(h) * back - s.x);
        astern = Math.sign(wrap(bearing - want));
        break;
      }
      const speed = Math.hypot(s.vx, s.vy), drift = Math.atan2(s.vy, s.vx);
      const forward = s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta);
      const rate = clamp(Math.abs(forward) / c.length * 1.1, .12, .7);
      // She goes on making the leeway she makes now.
      const leeway = forward > .3 ? clamp(wrap(drift - s.theta), -35 * D, 35 * D) : 0;
      // The least room left over, in metres, if she steers for `to`.
      function spare(to, slack) {
        let x = s.x, y = s.y, heading = s.theta, v = forward, least = Infinity, swing = s.omega || 0;
        // Where the others get to: a boat that is turning goes on turning.
        const path = near.map(o => ({ x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0,
          theta: o.theta ?? Math.atan2(o.vy || 0, o.vx || 0), turn: clamp(o.omega || 0, -.7, .7) }));
        const step = .4;
        for (let t = step; t <= ahead; t += step) {
          // She cannot stop one swing and start another at once.
          swing += clamp(clamp(wrap(to - heading) / step, -rate, rate) - swing, -.9 * step, .9 * step);
          heading += swing * step;
          const into = Math.abs(wrap(heading - origin)) < know.up - 8 * D;
          const aim = slack ? 0 : into ? 0 : Math.max(Math.abs(forward), know.upSpeed * .8);
          v += (aim - v) * step / (slack || into ? 3 : 4);
          // Her way over the ground turns with her; astern it is what it is.
          const along = forward > .3 || speed < .2 ? heading + leeway : drift;
          x += Math.cos(along) * (forward > .3 || speed < .2 ? v : speed) * step;
          y += Math.sin(along) * (forward > .3 || speed < .2 ? v : speed) * step;
          const ux = Math.cos(heading), uy = Math.sin(heading);
          // Room counts most where it is soonest needed.
          const fade = 1 - t / (ahead * 2.5);
          for (const [i, o] of near.entries()) {
            if (stands[i] && t > 2.5) continue;
            const keep = stands[i] ? c.beam * .9 + .5 : Math.max(c.beam * 1.6 + .6, c.length * G.keep);
            const p = path[i], turned = t < 1.6 ? p.turn * step : 0, cos = Math.cos(turned), sin = Math.sin(turned);
            [p.vx, p.vy] = [p.vx * cos - p.vy * sin, p.vx * sin + p.vy * cos];
            p.theta += turned; p.x += p.vx * step; p.y += p.vy * step;
            const gap = between(x, y, ux, uy, half, p.x, p.y, Math.cos(p.theta), Math.sin(p.theta), (o.length ?? c.length) / 2);
            least = Math.min(least, (gap - keep * fade) / (1 + t * .15));
          }
          for (const mark of marks) {
            const gap = between(x, y, ux, uy, half, mark.x, mark.y, 1, 0, 0);
            least = Math.min(least, (gap - ((mark.radius ?? .5) + c.beam * .5 + .4)) / (1 + t * .15));
          }
        }
        return least;
      }
      let best = { want, ease, spare: spare(want, ease) };
      if (best.spare >= 0) return best;
      // Something is in the way: the sheet is then for keeping clear, not waiting.
      let cost = Infinity;
      for (const offset of [0, 15, -15, 30, -30, 50, -50, 75, -75, 105, -105, 140, -140]) {
        for (const slack of [false, true]) {
          const to = want + offset * D, left = spare(to, slack);
          // Enough room, and as near as can be to what she meant to do.
          // Before the gun there is nothing to lose by waiting.
          const price = (left >= 0 ? Math.abs(offset) + (slack && !ease ? course.started ? 25 : 5 : 0) : 1000 - left * 100) +
            (astern && Math.sign(offset) === -astern ? 20 : 0);
          if (price < cost) { cost = price; best = { want: to, ease: slack, spare: left, acted: true }; }
        }
      }
      return best;
    }

    // The gap between two hulls taken as lines: middle, direction and half length.
    function between(ax, ay, aux, auy, a, bx, by, bux, buy, b) {
      const dx = bx - ax, dy = by - ay, dot = aux * bux + auy * buy, da = dx * aux + dy * auy, db = dx * bux + dy * buy;
      const den = 1 - dot * dot;
      let p = den > 1e-6 ? clamp((da - db * dot) / den, -a, a) : clamp(da, -a, a);
      let q = clamp(p * dot - db, -b, b);
      p = clamp(q * dot + da, -a, a);
      return Math.hypot(ax + aux * p - bx - bux * q, ay + auy * p - by - buy * q);
    }

    // A boat as the rules read her.
    function asRuled(o, origin) {
      const heading = o.theta ?? Math.atan2(o.vy || 0, o.vx || 0);
      return { x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0, heading, length: o.length,
        // From head to wind until close hauled she is tacking (rule 13).
        tacking: Math.abs(wrap(heading - origin)) < 30 * D,
        boomSide: (o.boom || 0) > 0 ? 'starboard' : 'port' };
    }

    // What that answer means for the rudder and the sheet.
    function keepClear(s, want, origin, twa, ruled, now) {
      const { them, action, size, time, distance } = ruled, side = Math.sign(twa) || tack;
      const off = Math.abs(wrap(want - origin)), turn = clamp(1.8 - distance / (size * 5), .4, 1);
      if (action === 'bear-away') {
        // Behind her stern where she will be.
        const x = them.x + them.vx * time - Math.cos(them.heading) * size * 1.8, y = them.y + them.vy * time - Math.sin(them.heading) * size * 1.8;
        const astern = Math.atan2(y - s.y, x - s.x), below = origin + side * Math.min(165 * D, off + turn * 45 * D);
        return { want: Math.sign(wrap(astern - origin)) === side && Math.abs(wrap(astern - origin)) > off ? astern : below };
      }
      if (action === 'luff') return { want: origin + side * Math.max(know.up, off - turn * 40 * D), ease: distance < size * 2.5 };
      if (action === 'tack' && Math.hypot(s.vx, s.vy) > know.upSpeed * .65 && now - turnedAt > 6) {
        tack = -side; turnedAt = now; thought = -Infinity;
        return { want: origin + tack * know.up };
      }
      return { want, ease: true };
    }

    return {
      level, get numbers() { return know; }, set numbers(value) { know = value; },
      get status() { return { target, tack, escape: escape > 0, heading, penalty: owed > 0 }; },
      // Rule 44: she takes her turns when she has got clear.
      penalize(turns) { if (!owed) { owed = turns * 2 * Math.PI; round = 0; way = 0; } },
      control(s, env, { now, dt, others = [] }) {
        const wind = P.windForState(s, env), from = wrap(s.theta + (wind.twa ?? 0) * -1);
        // Where the wind comes from, as a heading on the chart.
        const origin = Math.atan2(-wind.vy, -wind.vx), mean = (90 - (env.direction || 0)) * D;
        const speed = Math.hypot(s.vx, s.vy), twa = wrap(s.theta - origin);
        const bias = L.sheet * Math.sin(now * .23 + phase);
        const order = { attack: know.attack, bias, steer: 0 };
        clock = now;
        G = !farOff || course.started && course.model.buoys.some(b => !ROUNDED.has(b.role) && Math.hypot(b.x - s.x, b.y - s.y) < c.length * 8) ? CLOSE : GOOD;
        if (course.finished) {
          // Home: she reaches off out of the way, still looking where she goes.
          const home = open(s, origin + Math.PI / 2, 40) ? origin + Math.PI / 2 : deepest(s) ?? s.theta;
          const free = room(s, home, false, origin, others);
          order.noExtra = true; order.steer = steerTo(s, free.want);
          // With a boat close by she keeps way on: a boat with her sheet let go
          // cannot steer, and drifts onto the one beside her.
          const crowded = others.some(o => Math.hypot(o.x - s.x, o.y - s.y) < c.length * 4);
          if (!crowded && (!free.acted || free.ease)) order.sheet = 0;
          return controls(P, c, s, env, order);
        }
        if (now < course.gunAtMs / 1000) {
          // Behind the line: hold her head to the start and ease until it is time.
          const goal = aim(s, origin), away = -((s.x - course.model.startLine.centre.x) * course.model.axis.x + (s.y - course.model.startLine.centre.y) * course.model.axis.y);
          // Close-hauled she gains on the line only the share of her track that points at it.
          const rise = Math.max(.3, Math.cos(know.upTrack)), row = slot ? slot.row * slot.gap * rise : 0;
          const left = course.gunAtMs / 1000 - now, going = left < (away - row) / Math.max(.6, know.upSpeed * rise) + 4 && away > c.length * .9;
          const want = goal.heading ?? Math.atan2(goal.y - s.y, goal.x - s.x);
          const held = Math.abs(wrap(want - origin)) < know.up ? origin + (wrap(want - origin) >= 0 ? 1 : -1) * know.up : want;
          const ruled = sailByRules(s, held, origin, others, null);
          const clear = ruled ? keepClear(s, held, origin, twa, ruled, now) : { want: held };
          const free = room(s, clear.want, false, origin, others);
          order.steer = steerTo(s, free.want);
          if (!going && !(free.acted && !free.ease)) order.sheet = Math.max(0, speed < .3 ? .12 : 0);
          // Never over the line before the gun: she lets go of the sheet in time.
          const closing = s.vx * course.model.axis.x + s.vy * course.model.axis.y;
          if (clear.ease || free.ease || closing * left > away - c.length * .8) order.sheet = 0;
          if (closing * 2 > away - c.length * .8) order.steer = steerTo(s, room(s, origin + (Math.sign(twa) || tack) * 90 * D, false, origin, others).want);
          order.noExtra = true;
          progressAt = now; slow = 0; spot = null;
          return controls(P, c, s, env, order);
        }
        // In irons: head to wind with no way forward, drifting astern or not. She
        // keeps the rudder hard one way until she has fallen well off; a
        // helm that changes its mind as she swings holds her there.
        const forward = s.vx * Math.cos(s.theta) + s.vy * Math.sin(s.theta);
        stalled = Math.abs(twa) < 40 * D && forward < .4 ? stalled + dt : 0;
        if (!irons && stalled > .7) { irons = Math.sign(twa) || tack; held = 0; }
        if (irons) {
          if (Math.abs(twa) > 45 * D) {
            tack = Math.sign(twa); turnedAt = now; thought = -Infinity; irons = 0; stalled = 0;
            escape = 16; escapeSide = tack; escapeFrom = null; slow = 0; progressAt = now; spot = null;
          } else {
            // Not round after a long try: the other way.
            held += dt;
            if (held > 7) { irons = -irons; held = 0; }
            order.sheet = .65; order.noExtra = true;
            order.steer = (forward < -.05 ? -1 : 1) * -irons;
            return controls(P, c, s, env, order);
          }
        }
        // The penalty: round she goes, both through the wind and stern through it.
        if (owed > 0) {
          if (!way) {
            // Only when clear of the others.
            if (!others.some(o => Math.hypot(o.x - s.x, o.y - s.y) < c.length * 4)) { way = Math.sign(twa) || tack; last = s.theta; since = now; }
          } else {
            round += wrap(s.theta - last) * way; last = s.theta;
            if (round >= owed || now - since > 90) { owed = 0; way = 0; tack = Math.sign(twa) || tack; thought = -Infinity; spot = null; progressAt = now; }
            else {
              const free = room(s, s.theta + way * 70 * D, false, origin, others);
              order.steer = steerTo(s, free.want); order.noExtra = true;
              if (free.ease) order.sheet = .1;
              return controls(P, c, s, env, order);
            }
          }
        }
        // Stopped and fallen onto the other tack: sail that one.
        if (speed < .6 && Math.abs(twa) > 20 * D && Math.abs(twa) < 100 * D && Math.sign(twa) !== tack) {
          tack = Math.sign(twa); turnedAt = now; thought = -Infinity;
        }
        const goal = aim(s, origin);
        // Close to a mark every sailor looks sooner.
        const close = goal.tight && Math.hypot(goal.x - s.x, goal.y - s.y) < c.length * 9;
        if (now - thought >= (close ? Math.min(.5, L.think) : L.think) || heading === null) {
          thought = now;
          const chosen = route(s, goal, origin, mean, now);
          heading = chosen.heading + L.wander * Math.sin(now * .11 + phase * 1.7);
          // Leeway: point so that she goes where she means to.
          if (!chosen.beat && speed > 1) heading += clamp(wrap(s.theta - Math.atan2(s.vy, s.vx)), -10 * D, 10 * D);
        }
        let want = heading;
        // Stuck: no way on her for some seconds, or aground.
        slow = speed < Math.min(.45, know.upSpeed * .3) ? slow + dt : Math.max(0, slow - 2 * dt);
        const distance = Math.hypot(goal.x - s.x, goal.y - s.y);
        if (target !== lastTarget || distance < bestDistance - 3) { lastTarget = target; bestDistance = distance; progressAt = now; }
        const aground = !!s.ground?.contact && !deep(s.x, s.y);
        if (returning !== wasReturning) { wasReturning = returning; progressAt = now; bestDistance = distance; }
        // Nor when she has lain within a few metres too long.
        if (!spot || Math.hypot(s.x - spot.x, s.y - spot.y) > 6) spot = { x: s.x, y: s.y, since: now };
        // Head to wind and dead in the water: no waiting.
        if (escape <= 0 && (slow > 4 || aground || now - spot.since > 11 || now - progressAt > 45)) {
          spot = null;
          escape = 16;
          escapeSide = Math.sign(twa) || tack;
          escapeFrom = aground && terrain ? deepest(s) : null;
          progressAt = now; bestDistance = distance; slow = 0;
        }
        if (escape > 0) {
          escape -= dt;
          // Done as soon as she has way on again and is off the ground.
          if (forward > know.upSpeed * .65 && !aground) escape = 0;
          // Bear away and get way on her; off the ground, make for deep water.
          want = escapeFrom ?? origin + escapeSide * 95 * D;
          if (escapeFrom !== null && Math.abs(wrap(want - origin)) < 50 * D) want = origin + (wrap(want - origin) >= 0 ? 1 : -1) * 55 * D;
          order.bias = 0;
        } else {
          // The buoys are things to keep off too, and then the boats.
          want = clearOf(s, want, course.model.buoys);
          const ruled = sailByRules(s, want, origin, others, goal.from ?? null);
          if (ruled) {
            const clear = keepClear(s, want, origin, twa, ruled, now);
            want = clear.want;
            if (clear.ease) order.sheet = .1;
          }
          // Never dead into the wind.
          const into = wrap(want - origin);
          // Keeping clear never takes her through the wind: that costs all her way.
          if (Math.abs(wrap(want - heading)) > 5 * D && (Math.abs(into) < know.up - 4 * D || into * twa < 0 && Math.abs(into) < 90 * D))
            want = origin + (Math.sign(twa) || tack) * know.up;
        }
        // Land ahead: the nearest heading with water.
        const ahead = Math.max(14, c.length * 3, speed * 7);
        if (terrain && !open(s, want, ahead)) {
          for (let i = 1; i <= 12; i++) {
            const found = [1, -1].map(side => want + side * i * 15 * D)
              .find(angle => Math.abs(wrap(angle - origin)) >= know.up - 3 * D && open(s, angle, ahead));
            if (found !== undefined) {
              want = found;
              // She turns back on the other tack, away from the shore.
              if (escape <= 0 && heading !== null && wrap(found - origin) * tack < 0) { tack = -tack; turnedAt = now; thought = -Infinity; }
              break;
            }
          }
        }
        // To come through the wind she needs way on her. Without it she goes the
        // other way round, stern through the wind.
        const to = wrap(want - origin), crossing = to * twa < 0 && Math.abs(to) + Math.abs(twa) < Math.PI && Math.abs(twa) > 22 * D;
        if (crossing && speed < know.upSpeed * .65) want = origin + Math.sign(twa) * 150 * D;
        // Slow and pointing high: bear away until she has way on again.
        if (escape <= 0 && speed < know.upSpeed * .4 && Math.abs(twa) < know.up + 8 * D && Math.abs(wrap(want - origin)) < know.up + 8 * D)
          want = origin + (Math.sign(twa) || tack) * (know.up + 16 * D);
        // Slow and close to the wind she gets going soonest with the sheet well in;
        // further off, eased, so the sail draws and does not stall.
        if (speed < know.upSpeed * .5) order.bias = Math.abs(twa) < 75 * D ? .2 : -.15;
        // Last of all: room for her hull where she means to go.
        const free = room(s, want, false, origin, others);
        if (free.ease) order.sheet = .1;
        want = free.want;
        order.steer = steerTo(s, want);
        // A blade put hard over on a slow boat only brakes her.
        if (speed < know.upSpeed * .5 && Math.abs(wrap(want - origin) - twa) < 60 * D) order.steer = clamp(order.steer, -.55, .55);
        // Run by the lee and the boom comes over: a little higher.
        return controls(P, c, s, env, order);
      }
    };
  }

  return { LEVELS, calibrate, createHelm, waypoints, sheetFor, usable };
});
