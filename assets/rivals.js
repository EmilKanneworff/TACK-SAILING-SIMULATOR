/* The computer boats of a race sailed alone: their physics, their helms and
 * their own judging of the course. The same code runs in the browser's worker
 * and in the tests. They are stepped as the guests of a shared race are. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(require('./rival-helm.js'), require('./race-rules.js'));
  } else root.TackRivals = factory(root.TackRivalHelm, root.TackRaceRules);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Helm, Rules) {
  'use strict';
  const MAX = 8, FAR = 90;
  const COLOURS = ['#e8473f', '#3f7fe8', '#f2b233', '#38b36a', '#9b5de5', '#f15bb5', '#00b4d8', '#8d6e63'];
  const NAMES = ['Anna', 'Bo', 'Carla', 'Dan', 'Eva', 'Finn', 'Gry', 'Hans'];
  // What another boat must be told of her: where she is and how she lies.
  const POSE = ['x', 'y', 'vx', 'vy', 'theta', 'heel', 'pitch', 'heave', 'omega'];

  /* The start: a fixed place on the line for every boat, all on the player's
   * tack, so their tracks to the line run side by side and never cross. Each
   * waits where a close-hauled run of some seconds takes her to her place;
   * where the line is too short for all, a second row waits a few lengths
   * behind the first in the same lanes and starts a few seconds later. */
  function grid(model, boat, count) {
    const line = model.startLine, width = Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y);
    const along = { x: (line.b.x - line.a.x) / width, y: (line.b.y - line.a.y) / width };
    const axis = Math.atan2(model.axis.y, model.axis.x);
    const tack = Math.sign(Math.atan2(Math.sin(model.spawn.theta - axis), Math.cos(model.spawn.theta - axis))) || 1;
    // The track to the line, close-hauled, and how much of it gains on the line.
    const track = axis + tack * (boat.kind === 'foiler' ? 58 : 51) * Math.PI / 180;
    const dir = { x: Math.cos(track), y: Math.sin(track) }, rise = Math.cos(track - axis);
    // Lanes far enough apart, square to the tracks, that two side by side do not touch.
    const apart = Math.max(boat.beam * 3, boat.length * 1.1) / Math.max(.3, rise);
    const reach = width * .34, lanes = Math.max(1, Math.floor(2 * reach / apart) + 1);
    const step = lanes > 1 ? 2 * reach / (lanes - 1) : 0;
    // The middle lanes first, then outwards.
    const order = Array.from({ length: lanes }, (_, i) => -reach + i * step).sort((a, b) => Math.abs(a) - Math.abs(b));
    const run = Math.max(25, boat.length * 6), gap = Math.max(12, boat.length * 3);
    const clear = Math.max(10, boat.length * 2.5), places = [];
    for (let row = 0; places.length < count && row < 8; row++) for (const lane of order) {
      if (places.length >= count) break;
      const back = run + row * gap;
      const place = { x: line.centre.x + along.x * lane - dir.x * back, y: line.centre.y + along.y * lane - dir.y * back,
        theta: track, vx: 0, vy: 0, slot: { lane, row, tack, gap } };
      // Not on top of the player.
      if (Math.hypot(place.x - model.spawn.x, place.y - model.spawn.y) < clear) continue;
      places.push(place);
    }
    return places;
  }

  // The force ledgers and pressure patches are never drawn, and not sent.
  function pack(s) {
    const out = { ...s, crewJoints: undefined, hydro: s.hydro && { ...s.hydro, items: undefined },
      sail: s.sail && { ...s.sail, accumulator: undefined }, forces: s.forces && { ...s.forces, ledger: undefined } };
    if (s.foils) out.foils = Object.fromEntries(Object.entries(s.foils).map(([key, foil]) => [key, { ...foil, parts: undefined }]));
    if (out.forces?.foil) out.forces.foil = { ...out.forces.foil, parts: undefined };
    return out;
  }

  function create({ sim, env, model, boatId, count = 4, level = 'medium', world, gunTime, calibrate = true, skill, seed = 0, numbers = null }) {
    const P = sim.physics, boat = sim.profiles.get(boatId), field = { ...env, boatId };
    count = Math.max(0, Math.min(MAX, Math.floor(count) || 0));
    numbers = Helm.usable(numbers) ? { up: numbers.up, upTrack: numbers.upTrack, down: numbers.down, downTrack: numbers.downTrack, upSpeed: numbers.upSpeed, attack: numbers.attack } : null;
    // Numbers measured in an earlier race in this wind are used as they are.
    const measure = calibrate && count && !numbers ? Helm.calibrate({ sim, boatId, env: field }) : null;
    const places = grid(model, boat, count), ghost = { boatId, buoys: undefined };
    const fouled = [];
    const boats = places.map((place, i) => {
      const { slot, ...pose } = place, initial = { ...pose, time: world.time, crewPose: 2 };
      initial.crewSide = P.windwardCrewSide(P.windForState(initial, field)) || -1;
      const state = sim.createBoat(boatId, initial, field);
      sim.placeAtSafeSpawn(state);
      sim.alignSpawn(state, world, true);
      P.refresh(state, field);
      const course = new sim.Course({ ...env, boatId }, 'course', model.type, model);
      course.storage = false;
      course.beginCountdown((gunTime - 30) * 1000, state);
      const mine = typeof skill === 'function' ? skill(i) : level;
      const helm = Helm.createHelm({ sim, boatId, course, level: mine, seed: seed * 16 + i + 1, slot, numbers: numbers || undefined });
      return { id: 'rival' + (i + 1), name: NAMES[i], colour: COLOURS[i], level: mine, state, course, helm, time: null, control: null };
    });
    let ticks = 0, measured = !measure;
    // Pairs that have touched lately: one foul, one penalty.
    const fouls = new Map();
    // The others' stern waves, where the simulation keeps them (wakes.js).
    const wakes = sim.wakes?.();

    function learn(steps) {
      if (measured || !measure.run(steps)) return measured;
      measured = true;
      for (const b of boats) b.helm.numbers = measure.result();
      return true;
    }

    // Two have touched: the one who should have kept clear takes her turns.
    function judge({ a, b }, time, env) {
      const key = a < b ? a + b : b + a, was = fouls.get(key);
      fouls.set(key, time);
      if (was !== undefined && time - was < 8) return;
      const find = id => id === 'player' ? { id, state: ghost } : boats.find(q => q.id === id);
      const one = find(a), two = find(b);
      if (!one || !two) return;
      const wind = P.windForState(one.state, { ...env, boatId });
      const windFrom = Math.atan2(-wind.vy, -wind.vx);
      const pose = q => ({ x: q.state.x, y: q.state.y, vx: q.state.vx, vy: q.state.vy, heading: q.state.theta, length: boat.length,
        tacking: Math.abs(Math.atan2(Math.sin(q.state.theta - windFrom), Math.cos(q.state.theta - windFrom))) < Math.PI / 6,
        boomSide: q.state.boom > 0 ? 'starboard' : 'port' });
      const ruling = Rules.rightOfWay(pose(one), pose(two), { windFrom });
      const guilty = ruling.keepClear === 'a' ? one : two;
      guilty.helm?.penalize(Rules.penalty({ rules: [ruling.rule] }).turns);
      fouled.push({ time, boat: guilty.id, rule: ruling.rule, pair: [a, b] });
    }

    // Rule 31: her hull against a mark of the course costs one turn.
    function marks(q, time) {
      const s = q.state, cos = Math.cos(s.theta), sin = Math.sin(s.theta), half = boat.length / 2;
      for (const mark of model.buoys) {
        const along = Math.max(-half, Math.min(half, (mark.x - s.x) * cos + (mark.y - s.y) * sin));
        if (Math.hypot(mark.x - s.x - cos * along, mark.y - s.y - sin * along) > (mark.radius ?? .5) + boat.beam * .4) continue;
        const key = q.id + mark.id, was = fouls.get(key);
        fouls.set(key, time);
        if (was !== undefined && time - was < 8) continue;
        q.helm.penalize(Rules.penalty({ rules: ['31'] }).turns);
        fouled.push({ time, boat: q.id, rule: '31', pair: [q.id, mark.id] });
      }
    }

    /* One step of the shared clock. `world` is the player's sea and wind after
     * the step, `player` her pose, `lee` the air her sails leave. */
    function step(dt, { world, gunTime, env: now = env, player = null, lee = [], coarse = false }) {
      ticks++;
      const entries = [], before = new Map();
      const lees = [...lee.map(l => ({ ...l, id: 'player' })), ...boats.flatMap(b => sim.cloth.lees([b.state]).map(l => ({ id: b.id, ...l })))];
      const others = boats.map(b => ({ id: b.id, x: b.state.x, y: b.state.y, vx: b.state.vx, vy: b.state.vy, theta: b.state.theta, boom: b.state.boom, length: boat.length }));
      if (player) others.push({ ...player, id: 'player' });
      const stepped = [];
      if (player) Object.assign(ghost, player, { boatId: player.boatId || boatId });
      wakes?.record([...boats.map(b => b.state), ...(player ? [ghost] : [])], world.time);
      for (const b of boats) {
        const s = b.state;
        // On a slow computer a boat far off is reckoned every other step, at
        // twice the length. From there nobody can tell.
        let h = dt;
        if (coarse && player && Math.hypot(s.x - player.x, s.y - player.y) > FAR) {
          if ((ticks + Number(b.id.slice(5))) % 2) continue;
          h = dt * 2;
        }
        stepped.push({ b, h });
        if (b.course.gunAtMs !== gunTime * 1000) {
          // The player's clock was held over a pause; hers is held too.
          const moved = gunTime * 1000 - b.course.gunAtMs;
          for (const key of ['gunAtMs', 'countdownAtMs', 'startedAtMs']) if (Number.isFinite(b.course[key])) b.course[key] += moved;
        }
        const own = { ...now, boatId };
        // Weight, sheet and rudder sixty times a second is more than any sailor.
        if (!b.control || (ticks + b.id.length) % 3 === 0 || s.capsized)
          b.control = b.helm.control(s, own, { now: world.time, dt: dt * 3, others: others.filter(o => o.id !== b.id) });
        before.set(b.id, { x: s.x, y: s.y, theta: s.theta, heel: s.heel, pitch: s.pitch, capsized: s.capsized, recovering: s.recovering });
        sim.stepFleetBoat(s, b.control, { ...own, lee: lees.filter(l => l.id !== b.id), ironsHelp: b.control.ironsHelp, helmHold: false,
          controlRate: b.control.controlRate, controlSensitivity: b.control.controlSensitivity, motionDamping: b.control.motionDamping,
          marks: model.buoys, wakes }, h, world, world.time * 1000);
        entries.push({ id: b.id, state: s });
      }
      if (player) entries.push({ id: 'player', state: ghost });
      const met = sim.resolveContacts(entries)?.pairs ?? [];
      for (const pair of met) judge(pair, world.time, now);
      for (const { b, h } of stepped) {
        // A bump moves her only a little. Her track is judged as the player's is alone.
        const was = before.get(b.id), events = b.course.update(was, b.state, h, { nowMs: world.time * 1000,
          discontinuity: !!(b.state.recovering || was.recovering || b.state.capsized || was.capsized) });
        if (events.some(e => e.type === 'finish')) b.time = b.course.time;
        if (b.time === null) marks(b, world.time);
      }
    }

    return { boats, fouled, learn, step, pack, get measured() { return measured; }, get numbers() { return numbers || measure?.result(); } };
  }

  return { create, grid, pack, MAX, FAR, COLOURS, NAMES, POSE };
});
