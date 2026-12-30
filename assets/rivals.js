/* The computer boats of a race sailed alone: their physics, their helms and
 * their own judging of the course. The same code runs in the browser's worker
 * and in the tests. They are stepped as the guests of a shared race are. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./rival-helm.js'));
  else root.TackRivals = factory(root.TackRivalHelm);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Helm) {
  'use strict';
  const MAX = 8, FAR = 90;
  const COLOURS = ['#e8473f', '#3f7fe8', '#f2b233', '#38b36a', '#9b5de5', '#f15bb5', '#00b4d8', '#8d6e63'];
  const NAMES = ['Anna', 'Bo', 'Carla', 'Dan', 'Eva', 'Finn', 'Gry', 'Hans'];
  // What another boat must be told of her: where she is and how she lies.
  const POSE = ['x', 'y', 'vx', 'vy', 'theta', 'heel', 'pitch', 'heave', 'omega'];

  // Behind the line, on both sides of the player, in rows where the line is short.
  function grid(model, boat, count) {
    const line = model.startLine, width = Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y);
    const along = { x: (line.b.x - line.a.x) / width, y: (line.b.y - line.a.y) / width };
    const spacing = Math.max(6, boat.beam * 2.4, boat.length * 1.3);
    const own = (model.spawn.x - line.centre.x) * along.x + (model.spawn.y - line.centre.y) * along.y;
    const back = -((model.spawn.x - line.centre.x) * line.normal.x + (model.spawn.y - line.centre.y) * line.normal.y);
    const places = [];
    for (let row = 0; places.length < count && row < 8; row++) {
      for (let i = 1; places.length < count && i <= 8; i++) for (const side of [1, -1]) {
        const lateral = own + side * i * spacing + (row % 2) * spacing / 2;
        if (places.length >= count || Math.abs(lateral) > Math.max(width * .45, spacing * 1.6)) continue;
        const setback = back + row * Math.max(12, boat.length * 1.8);
        places.push({ x: line.centre.x + along.x * lateral - line.normal.x * setback,
          y: line.centre.y + along.y * lateral - line.normal.y * setback, theta: model.spawn.theta, vx: 0, vy: 0 });
      }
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

  function create({ sim, env, model, boatId, count = 4, level = 'medium', world, gunTime, calibrate = true, skill }) {
    const P = sim.physics, boat = sim.profiles.get(boatId), field = { ...env, boatId };
    count = Math.max(0, Math.min(MAX, Math.floor(count) || 0));
    const measure = calibrate && count ? Helm.calibrate({ sim, boatId, env: field }) : null;
    const places = grid(model, boat, count), ghost = { boatId, buoys: undefined };
    const boats = places.map((place, i) => {
      const initial = { ...place, time: world.time, crewPose: 2 };
      initial.crewSide = P.windwardCrewSide(P.windForState(initial, field)) || -1;
      const state = sim.createBoat(boatId, initial, field);
      sim.placeAtSafeSpawn(state);
      sim.alignSpawn(state, world, true);
      P.refresh(state, field);
      const course = new sim.Course({ ...env, boatId }, 'course', model.type, model);
      course.storage = false;
      course.beginCountdown((gunTime - 30) * 1000, state);
      const mine = typeof skill === 'function' ? skill(i) : level;
      const helm = Helm.createHelm({ sim, boatId, course, level: mine, seed: i + 1 });
      return { id: 'rival' + (i + 1), name: NAMES[i], colour: COLOURS[i], level: mine, state, course, helm, time: null, control: null };
    });
    let ticks = 0, measured = !measure;
    // The others' stern waves, where the simulation keeps them (wakes.js).
    const wakes = sim.wakes?.();

    function learn(steps) {
      if (measured || !measure.run(steps)) return measured;
      measured = true;
      for (const b of boats) b.helm.numbers = measure.result();
      return true;
    }

    /* One step of the shared clock. `world` is the player's sea and wind after
     * the step, `player` her pose, `lee` the air her sails leave. */
    function step(dt, { world, gunTime, env: now = env, player = null, lee = [], coarse = false }) {
      ticks++;
      const entries = [], before = new Map();
      const lees = [...lee.map(l => ({ ...l, id: 'player' })), ...boats.flatMap(b => sim.cloth.lees([b.state]).map(l => ({ id: b.id, ...l })))];
      const others = boats.map(b => ({ id: b.id, x: b.state.x, y: b.state.y, vx: b.state.vx, vy: b.state.vy, length: boat.length }));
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
      sim.resolveContacts(entries);
      for (const { b, h } of stepped) {
        // A bump moves her only a little. Her track is judged as the player's is alone.
        const was = before.get(b.id), events = b.course.update(was, b.state, h, { nowMs: world.time * 1000,
          discontinuity: !!(b.state.recovering || was.recovering || b.state.capsized || was.capsized) });
        if (events.some(e => e.type === 'finish')) b.time = b.course.time;
      }
    }

    return { boats, learn, step, pack, get measured() { return measured; }, get numbers() { return measure?.result(); } };
  }

  return { create, grid, pack, MAX, FAR, COLOURS, NAMES, POSE };
});
