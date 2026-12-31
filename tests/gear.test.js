'use strict';
// The boats' gear, measured in the real model. Orders and readings follow
// docs/udstyr-aftale.md; the numbers are explained in docs/udstyr.md.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const { neutral } = require('../server/room');

const sim = createSimulation(), P = sim.physics, Gear = sim.gear, D = Math.PI / 180, KNOT = 1.94384;
const BOATS = ['laser', 'dinghy', 'yacht', 'ac75', 'ac72', 'ferry', 'rib', 'jetski', 'mahogni', 'skiff'];
const calm = { direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'hard' };
const bare = { sheetTarget: 0, rig: { mainDown: true, jibDown: true } };
// The wind is from the north. Positive angles have it on the starboard side.
const heading = twa => P.wrap(Math.PI / 2 + twa * D);
const hold = theta => s => Math.max(-1, Math.min(1, 3 * P.wrap(s.theta - theta) + 1.4 * s.omega));

function launch(id, wind, start = {}, extra = {}) {
  const env = { ...calm, speed: wind, ...extra, boatId: id };
  return { env, s: sim.createBoat(id, { x: 0, y: -5000, vx: 0, vy: 0, ...start }, env) };
}
function under(id, wind, twa, speed, sheet = .6) {
  const theta = heading(twa);
  return launch(id, wind, { theta, vx: speed * Math.cos(theta), vy: speed * Math.sin(theta), sheet });
}
function sail(boat, seconds, control = {}, each) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const ask = typeof control === 'function' ? control(boat.s, i / 60) : control;
    sim.stepBoat(boat.s, { difficulty: 'hard', steer: 0, trim: 0, ...ask }, boat.env, 1 / 60);
    each?.(boat.s, i / 60);
  }
  return boat.s;
}
function way(s) {
  const a = P.axes(s.theta), x = s.vx - (s.waterX || 0), y = s.vy - (s.waterY || 0);
  const ahead = (x * a.fx + y * a.fy) * KNOT, side = (x * a.rx + y * a.ry) * KNOT;
  return { ahead, side, speed: Math.hypot(ahead, side), leeway: Math.abs(Math.atan2(side, ahead)) / D };
}
const healthy = s => {
  for (const key of ['x', 'y', 'theta', 'vx', 'vy', 'omega', 'heel', 'pitch', 'heave', 'boom', 'rudder']) assert.ok(Number.isFinite(s[key]), s.boatId + ' ' + key);
  JSON.stringify(s.gear ?? {}, (key, value) => { if (typeof value === 'number') assert.ok(Number.isFinite(value), s.boatId + ' gear.' + key); return value; });
};

test('every boat lists only gear such a boat has', () => {
  const has = Object.fromEntries(BOATS.map(id => [id, new Set(Gear.list(id))]));
  for (const id of BOATS) for (const name of ['anchor', 'berth']) assert.ok(has[id].has(name), id + ' ' + name);
  // A board of 2.20 m carries nothing of the kind.
  assert.deepEqual([...Gear.list('windsurfer')], []);
  assert.deepEqual(BOATS.filter(id => has[id].has('board')), ['laser', 'skiff']);
  assert.deepEqual(BOATS.filter(id => has[id].has('rudder')), ['laser']);
  assert.deepEqual(BOATS.filter(id => has[id].has('engine')), ['dinghy', 'yacht']);
  assert.deepEqual(BOATS.filter(id => has[id].has('fenders')), ['dinghy', 'yacht', 'ferry', 'mahogni']);
  assert.deepEqual(BOATS.filter(id => has[id].has('pilot')), ['yacht', 'ferry']);
  assert.ok(!has.laser.has('heaveTo') && !has.ferry.has('release'));
  const { s, env } = launch('laser', 5);
  assert.deepEqual(Gear.available(s, env, 'engine'), { ok: false, reason: 'Findes ikke på denne båd' });
  // Gear another boat has does nothing here, whoever asks for it.
  sail({ s, env }, 1, { gear: { engine: 1, furl: 1, traveller: 1, preventer: true, fenders: true } });
  const r = Gear.read(s, env);
  assert.deepEqual([r.engine.rpm, r.furl, r.traveller, r.preventer.on, r.fenders.out], [0, 0, 0, false, 0]);
});

test('gear left alone changes nothing, bit for bit', () => {
  const usual = { board: 1, rudderUp: false, anchor: false, release: false, heaveTo: false, vang: .55, traveller: 0, preventer: false,
    pilot: { mode: 'off' }, mooring: false, engine: null, furl: 0, berth: false, fenders: false };
  for (const id of BOATS) {
    const runs = [undefined, {}, usual].map(gear => {
      const boat = launch(id, 9, { vx: 1 }, { gusts: .3, waveHeight: .5 });
      const trace = [];
      sail(boat, 6, (s, t) => ({ steer: Math.sin(t), sheetTarget: .5 + .4 * Math.sin(t / 2), motor: id === 'ferry' ? { throttle: .6 } : undefined, ...(gear && { gear }) }),
        s => trace.push(s.x, s.y, s.theta, s.heel, s.pitch, s.heave, s.boom, s.forces.roll, s.forces.yaw));
      assert.equal(boat.s.gear, undefined, id);
      return trace;
    });
    assert.deepEqual(runs[1], runs[0], id);
    assert.deepEqual(runs[2], runs[0], id);
  }
});

test('a Laser with her board up slides sideways and is a little faster downwind', () => {
  const beat = board => {
    const boat = under('laser', 5, 55, 2, .75), steer = hold(heading(55));
    sail(boat, 25, s => ({ steer: steer(s), steerDigital: false, sheetTarget: .75, crewPose: 2, crew: 1, gear: { board } }));
    return way(boat.s);
  };
  const down = beat(1), half = beat(.5), up = beat(0);
  assert.ok(down.leeway < 3, 'nede ' + down.leeway);
  assert.ok(half.leeway > down.leeway * 1.3, 'halvt ' + half.leeway);
  assert.ok(up.leeway > 10 && up.leeway > 5 * down.leeway, 'oppe ' + up.leeway);
  const run = board => {
    const boat = under('laser', 5, 165, 2, .1), steer = hold(heading(165));
    sail(boat, 25, s => ({ steer: steer(s), steerDigital: false, sheetTarget: .08, gear: { board } }));
    return way(boat.s).ahead;
  };
  const [slow, fast] = [run(1), run(0)];
  assert.ok(fast > slow + .05, slow + ' ' + fast);
});

test('the board takes its time, and is pushed down before a capsized Laser is righted', () => {
  const boat = under('laser', 5, 90, 1.5, .3);
  sail(boat, .5, { sheetTarget: .3, gear: { board: 0 } });
  const moving = Gear.read(boat.s).board;
  assert.ok(moving > .4 && moving < .9, String(moving));
  sail(boat, 2, { sheetTarget: .3, gear: { board: 0 } });
  assert.equal(Gear.read(boat.s).board, 0);
  assert.ok(Gear.rightingGrip(boat.s) < .05);
  let ms = 0, fell = null, ready = null, atLift = null;
  Object.assign(boat.s, { heel: 1.35, heelRate: 1 });
  for (let i = 0; i < 700 && ready === null; i++) {
    ms += 1000 / 60;
    sim.recovery.update(boat.s, boat.env, ms);
    sim.stepBoat(boat.s, { difficulty: 'hard', sheetTarget: .3, gear: { board: 0 } }, boat.env, 1 / 60);
    if (boat.s.capsized) fell ??= ms;
    if (boat.s.recovering && boat.s.recoveryState.elapsed >= sim.recovery.timing(boat.s).liftStartSeconds) atLift ??= Gear.read(boat.s).board;
    if (fell !== null && !boat.s.capsized && !boat.s.recovering) ready = ms;
  }
  assert.equal(atLift, 1);
  assert.ok(ready - fell < 7000, String(ready - fell));
});

test('a Laser with her rudder up hardly answers the tiller', () => {
  const turn = (rudderUp, steer) => {
    const boat = under('laser', 4, 100, 2.2, .3);
    sail(boat, 2.5, { sheetTarget: .3, gear: { rudderUp } });
    const from = boat.s.theta;
    sail(boat, 1.5, { steer, sheetTarget: .3, gear: { rudderUp } });
    return { turned: P.wrap(boat.s.theta - from) / D, wet: boat.s.forces.rudder.wet };
  };
  const down = Math.abs(turn(false, 1).turned - turn(false, -1).turned), up = Math.abs(turn(true, 1).turned - turn(true, -1).turned);
  assert.ok(down > 25, String(down));
  assert.ok(up < down * .12, up + ' ' + down);
  assert.ok(turn(true, 1).wet < .05);
});

// Off Faaborg, 13 m deep. The bottom falls to 30 m to leeward.
const anchorage = { x: 133, y: -140 };
test('the anchor holds with a long line, and drags with a short one in a hard wind', () => {
  const lie = (id, wind, rode, seconds = 100) => {
    const boat = launch(id, wind, { ...anchorage, theta: heading(35) });
    let down = null, sheer = 0;
    sail(boat, seconds, { ...bare, gear: { anchor: true, ...(rode && { rode }) } }, (s, t) => {
      const a = s.gear.anchor;
      if (a?.phase === 'down') down ??= { x: a.x, y: a.y, t };
      if (t > seconds * .6) sheer = Math.max(sheer, Math.abs(s.wind.twa) / D);
    });
    healthy(boat.s);
    const a = Gear.read(boat.s, boat.env).anchor;
    return { ...a, down, sheer, moved: Math.hypot(a.x - down.x, a.y - down.y), speed: way(boat.s).speed };
  };
  for (const id of ['yacht', 'dinghy', 'ferry']) {
    for (const wind of [7, 14]) {
      const held = lie(id, wind);
      assert.ok(held.holding && !held.dragging, id + ' ' + wind);
      assert.ok(held.moved < 6, id + ' flyttede ' + held.moved);
      assert.ok(held.down.t > 5, 'falder for hurtigt');
    }
    const short = lie(id, 16, 20);
    assert.ok(short.dragging && !short.holding, id);
    assert.ok(short.moved > 15, id + ' ' + short.moved);
  }
  assert.ok(lie('laser', 6, undefined, 70).holding);
  for (const id of ['ac75', 'ac72']) {
    const held = lie(id, 15);
    assert.ok(held.holding && held.moved < 6, id + ' ' + held.moved);
  }
  const swung = lie('yacht', 10, undefined, 220);
  assert.ok(swung.sheer < 65, 'svajer ' + swung.sheer);
  assert.equal(swung.line[0].height.toFixed(1), (-swung.depth).toFixed(1));
  assert.ok(swung.line.length > 4 && swung.line.at(-1).height > 0);
});

test('an anchored Laser stays upright in 15 m/s with the sail down, and in 13 m/s let go with the crew to windward', () => {
  const asks = { nede: { ...bare, crewPose: 1 }, sluppet: { crewPose: 2, crew: 1, release: true } };
  // Loose cloth flogs. In 15 m/s it pulls to leeward with an eighth of the wind's
  // pressure on its area, about 250 Nm, and jerks the mast from side to side. That
  // is more than a sailor amidships can hold and as much as one on the side deck
  // can. So he sits out until the sail is down, and moves over as the boat swings.
  const down = { ...bare, crewPose: 2, crew: 1 };
  for (const [name, { release, ...ask }] of Object.entries(asks)) for (const difficulty of ['hard', 'easy']) {
    const boat = launch('laser', name === 'nede' ? 15 : 13, { ...anchorage, theta: heading(35) });
    let most = 0;
    sail(boat, 90, (s, t) => ({ ...(name === 'nede' && t < 8 ? down : ask), ...(release && { crew: P.windwardCrewSide(s.wind) || 0 }), difficulty, gear: { anchor: true, release } }), s => { assert.ok(!s.capsized, name + ' ' + difficulty); most = Math.max(most, Math.abs(s.heel) / D); });
    assert.ok(most < 30, name + ' ' + most);
  }
});

test('a longer line pulls flatter and holds better on every bottom', () => {
  const k = Gear.ANCHOR.yacht, weight = k.mass * 9.81;
  const most = (rode, bottom) => {
    let best = 0;
    // Past the straight length the line itself stretches.
    for (let x = rode - 14; x < 1.06 * Math.sqrt(rode * rode - 14 * 14); x += .05) {
      const r = Gear.catenary(k, rode, 14, x);
      if (r.H <= weight * Gear.BOTTOM[bottom].hold * Gear.angleHold(r.uplift)) best = Math.max(best, r.H);
    }
    return best;
  };
  for (const bottom of Object.keys(Gear.BOTTOM)) assert.ok(most(80, bottom) > 1.6 * most(28, bottom), bottom);
  assert.ok(most(70, 'sand') > most(70, 'mud') && most(70, 'mud') > most(70, 'weed'));
  // The line is conservative: the pull only depends on where the ends are.
  let previous = 0;
  for (let x = 55; x < 68; x += .5) { const { H } = Gear.catenary(k, 70, 14, x); assert.ok(H >= previous); previous = H; }
});

test('the anchor gives no energy, is refused at speed and in deep water, and comes home', () => {
  const boat = launch('yacht', 0, { ...anchorage, vx: .5 });
  let fastest = 0;
  // The line is out after 12 seconds, and she has run to its end after a minute.
  sail(boat, 60, { ...bare, gear: { anchor: true, rode: 30 } }, (s, t) => { if (t > 12) fastest = Math.max(fastest, Math.hypot(s.vx, s.vy)); });
  assert.ok(fastest < .5, String(fastest));
  assert.ok(way(boat.s).speed < .4);
  sail(boat, 2, bare);
  assert.equal(Gear.read(boat.s, boat.env).anchor.phase, 'weighing');
  sail(boat, 40, bare);
  assert.equal(Gear.read(boat.s, boat.env).anchor.phase, 'stowed');
  assert.equal(Gear.available(under('yacht', 5, 90, 3).s, {}, 'anchor').reason, 'For høj fart til at ankre');
  // Far from every land, where the bed lies deepest.
  assert.match(Gear.available(launch('yacht', 5, { y: -50000 }).s, {}, 'anchor').reason, /^For dybt til ankeret/);
});

// A level bottom ten metres down, for times that can be compared.
function lieAt(id, wind, lie, extra = {}, depth = 10) {
  const flat = createSimulation(), env = { ...calm, speed: wind, boatId: id, ...extra };
  flat.terrain.heightAt = () => -depth;
  const s = flat.createBoat(id, { x: 0, y: -5000, vx: 0, vy: 0, theta: heading(35) }, env);
  const stages = [], run = (anchor, seconds, each) => {
    for (let i = 0; i < seconds * 60; i++) {
      flat.stepBoat(s, { ...bare, difficulty: 'hard', crewPose: 1, steer: 0, trim: 0, gear: { anchor } }, env, 1 / 60);
      const { stage } = flat.gear.read(s, env).anchor;
      if (stages.at(-1) !== stage) stages.push(stage);
      each?.(s, i / 60);
      if (!anchor && stage === 'stowed') return i / 60;
    }
    return Infinity;
  };
  run(true, lie);
  return { s, stages, run };
}
test('the anchor is home within half a minute in ten metres, later in a gale, and never with a jerk', () => {
  for (const id of BOATS) {
    const boat = lieAt(id, 8, 60);
    let pull = 0, fastest = 0;
    const time = boat.run(false, 60, s => { pull = Math.max(pull, s.gear.anchor?.tension ?? 0); fastest = Math.max(fastest, Math.hypot(s.vx, s.vy)); });
    healthy(boat.s);
    // The jetski carries no more than 25 metres of line, and the others twice that or more.
    assert.ok(time > (id === 'jetski' ? 7 : 12) && time < 32, id + ' ' + time);
    // The boat is pulled, not thrown: under six knots, and by no more than the windlass has.
    assert.ok(fastest < 3 && pull < 2.2 * Gear.ANCHOR[id].pull, id + ' ' + fastest + ' ' + pull);
  }
  const [easy, heavy] = [4, 18].map(wind => lieAt('yacht', wind, 90).run(false, 90));
  assert.ok(heavy > 1.25 * easy && heavy < 60, easy + ' ' + heavy);
  // A chain that comes taut on a wave asked for 139 kN of the ferry before.
  const rough = lieAt('ferry', 10, 60, { waveHeight: .6 });
  let peak = 0;
  assert.ok(rough.run(false, 60, s => { peak = Math.max(peak, s.gear.anchor?.tension ?? 0); }) < 35);
  assert.ok(peak < 25e3, String(peak));
});

test('an anchor that loses its hold while it is hauled comes along with its line', () => {
  // Hauled just as it begins to bite, in five metres, it tears loose.
  for (const [id, lie] of [['yacht', 56], ['yacht', 60], ['dinghy', 45], ['ac75', 60]]) {
    const boat = lieAt(id, 8, lie, {}, 5);
    let last = null, over = 0, jump = 0;
    boat.stages.length = 0;
    const time = boat.run(false, 40, s => {
      const a = s.gear.anchor;
      if (!a) return;
      const bow = P.bodyPoint(s, Gear.bowPoint(sim.profiles.get(id)));
      over = Math.max(over, Math.hypot(a.x - bow.x, a.y - bow.y) - a.rode);
      if (last) jump = Math.max(jump, Math.hypot(a.x - last.x, a.y - last.y));
      last = { x: a.x, y: a.y };
    });
    assert.ok(time < 20, id + ' ' + time);
    assert.ok(boat.stages.includes('lifting'), id + ' ' + boat.stages);
    assert.ok(over < .6 && jump < .4, id + ' ' + over + ' ' + jump);
  }
});

test('the anchor tells where it is in its work, from the splash until it is home', () => {
  // The Racer lies as deep as her weight, and drifts a tenth slower while the
  // line runs out: she is given the time for that.
  const boat = lieAt('dinghy', 9, 80);
  assert.deepEqual(boat.stages.slice(0, 4), ['falling', 'paying', 'slack', 'tightening']);
  assert.equal(boat.stages.at(-1), 'holding');
  boat.stages.length = 0;
  assert.ok(boat.run(false, 60) < 40);
  assert.equal(boat.stages[0], 'hauling');
  assert.deepEqual(boat.stages.slice(-3), ['breaking', 'lifting', 'stowed']);
  // With too little line in a hard wind she drags, and it says so.
  const short = launch('yacht', 16, { ...anchorage, theta: heading(35) });
  sail(short, 90, { ...bare, gear: { anchor: true, rode: 20 } });
  assert.equal(Gear.read(short.s, short.env).anchor.stage, 'dragging');
  // While it is let go it drops where it went in, and the boat drifts on.
  const drift = launch('laser', 0, { ...anchorage, vx: .9 });
  sail(drift, 5, { ...bare, crewPose: 1, gear: { anchor: true } });
  const { x, line } = Gear.read(drift.s, drift.env).anchor;
  assert.ok(line.at(-1).x - x > 2, line.at(-1).x + ' ' + x);
});

// Beside a quay in Faaborg, with the quay to port of the yacht's hull.
const quay = { x: 210.48, y: -99.74, theta: -1.7462, towards: { x: .98466, y: -.1745 } };
const BROADSIDE = {
  // The town quay hangs tyres out, which are fenders themselves, so she lies here.
  dinghy: { x: 210.48, y: -99.74, theta: -1.7462, nx: 0.9847, ny: -0.1745 },
  ferry: { x: 210.39, y: -99.73, theta: -1.7462, nx: 0.9847, ny: -0.1745 },
  yacht: { x: 210.48, y: -99.74, theta: -1.7462, nx: 0.9847, ny: -0.1745 }
};
// A corner with a deep wall, where a foil arm reaches the quay before the hull does.
const BANK = { x: -58.77, y: -53.18, theta: 2.9191 };
test('lines take a boat alongside and hold her against the wind; fenders soften the hit', () => {
  for (const id of ['yacht', 'ferry']) for (const direction of [0, 90, 270]) {
    const boat = launch(id, 9, { x: quay.x, y: quay.y, theta: quay.theta }, { direction });
    assert.ok(Gear.available(boat.s, boat.env, 'berth').ok, id);
    sail(boat, 3, { ...bare, gear: { berth: true, fenders: true } });
    assert.equal(Gear.read(boat.s, boat.env).berth.phase, 'taking');
    sail(boat, 60, { ...bare, gear: { berth: true, fenders: true } });
    const made = Gear.read(boat.s, boat.env);
    assert.equal(made.berth.phase, 'fast', id + direction);
    assert.equal(made.berth.name, 'Faaborg');
    assert.equal(made.berth.lines.length, 4);
    const { x, y } = boat.s;
    let moved = 0;
    sail(boat, 30, { ...bare, gear: { berth: true, fenders: true } }, s => { moved = Math.max(moved, Math.hypot(s.x - x, s.y - y)); });
    assert.ok(moved < .6, id + direction + ' ' + moved);
    sail(boat, 6, { ...bare, gear: {} });
    assert.equal(Gear.read(boat.s, boat.env).berth.phase, 'free');
    healthy(boat.s);
  }
  const hit = fenders => {
    const boat = launch('yacht', 0, { x: quay.x - quay.towards.x, y: quay.y - quay.towards.y, theta: quay.theta });
    sail(boat, 5, { ...bare, gear: { fenders } });
    Object.assign(boat.s, { vx: quay.towards.x * 1.5, vy: quay.towards.y * 1.5 });
    let peak = 0;
    sail(boat, 5, { ...bare, gear: { fenders } }, s => { peak = Math.max(peak, Math.hypot(s.ground.fx, s.ground.fy)); });
    return peak;
  };
  const [hard, soft] = [hit(false), hit(true)];
  assert.ok(hard > 1.6 * soft && soft > 0, hard + ' ' + soft);
  // Broadside against a long quay, at walking pace.
  for (const [id, spot] of Object.entries(BROADSIDE)) {
    const strike = fenders => {
      const boat = launch(id, 0, spot), c = sim.profiles.get(id), ask = { ...bare, gear: { fenders } };
      sail(boat, 5, ask);
      const gap = Gear.nearestDock(boat.s, c).distance - (fenders ? .35 : .1);
      Object.assign(boat.s, { x: boat.s.x + spot.nx * gap, y: boat.s.y + spot.ny * gap, vx: spot.nx * 1.5, vy: spot.ny * 1.5 });
      let peak = 0;
      sail(boat, 4, ask, s => { peak = Math.max(peak, Math.hypot(s.ground.fx, s.ground.fy)); });
      return peak;
    };
    const [without, padded] = [strike(false), strike(true)];
    assert.ok(padded < .75 * without && padded > 0, id + ' ' + without + ' ' + padded);
  }
  const quick = launch('yacht', 0, { x: quay.x, y: quay.y, theta: quay.theta, vy: -2 });
  assert.equal(Gear.available(quick.s, quick.env, 'berth').reason, 'For høj fart til at fortøje');
  assert.equal(Gear.available(launch('yacht', 0).s, {}, 'berth').reason, 'For langt fra broen');
});

test('a fender works only where it hangs, on piles and moored boats too', () => {
  const c = sim.profiles.get('yacht'), hung = Gear.fenderPlaces(c).filter(p => p.side === 1);
  // Lays her at rest with this spot of her starboard side `gap` metres from a thing.
  const beside = (at, theta, x, gap, fenders) => {
    const { s, env } = launch('yacht', 0, { theta }), a = P.axes(theta), off = sim.profiles.sideBeamAt(c, x) + gap;
    Object.assign(s, { x: at.x - x * a.fx - off * a.rx, y: at.y - x * a.fy - off * a.ry, heel: 0, pitch: 0, gear: { fenders } });
    const { fx, fy, fenders: pressed, dockId } = sim.terrain.contact(s, c, env);
    return { force: Math.hypot(fx, fy), pressed, dockId };
  };
  // A free-standing pile in Faaborg, 12 cm thick to each side. It stands in
  // the marina, which is drawn out to its true size.
  const pile = { x: -586.98, y: 569.08 }, turn = Math.PI / 4, between = (hung[1].x + hung[2].x) / 2;
  const on = beside(pile, turn, hung[2].x, .22, 1);
  assert.equal(on.dockId, 'pile');
  assert.ok(on.force > 5e3 && on.pressed.press.filter(Boolean).length === 1 && on.pressed.side === 1, JSON.stringify(on));
  assert.equal(beside(pile, turn, hung[2].x, .22, 0).force, 0);
  assert.equal(beside(pile, turn, between, .22, 1).force, 0);
  const missed = beside(pile, turn, between, .06, 1);
  assert.ok(missed.force === 0 && !missed.pressed, JSON.stringify(missed));
  // There the pile meets her side: she is stopped at once, harder than by a fender.
  {
    const { s, env } = launch('yacht', 0, { theta: turn }), a = P.axes(turn), off = sim.profiles.sideBeamAt(c, between) + .16;
    sail({ s, env }, 5, { ...bare, gear: { fenders: true } });
    Object.assign(s, { x: pile.x - between * a.fx - off * a.rx, y: pile.y - between * a.fy - off * a.ry, vx: .5 * a.rx, vy: .5 * a.ry });
    let hit = 0;
    sail({ s, env }, 1, { ...bare, gear: { fenders: true } }, q => { hit = Math.max(hit, Math.hypot(q.ground.fx, q.ground.fy)); });
    assert.ok(hit > 2 * on.force && s.touch.last.soft === false && s.touch.last.against === 'pile', hit + JSON.stringify(s.touch.last));
    assert.ok((s.x - pile.x) * a.rx + (s.y - pile.y) * a.ry < -sim.profiles.sideBeamAt(c, between), 'she stays on her side of it');
  }
  // Alongside a moored yacht of 11 m, 1.65 m from her middle to her side.
  const moored = { x: 33.3, y: 9.7 }, along = 40 * D;
  const soft = beside(moored, along, 0, 1.77, 1), without = beside(moored, along, 0, 1.77, 0);
  assert.equal(soft.dockId, 'moored');
  assert.ok(soft.force > 5e3 && soft.pressed.press.filter(Boolean).length >= 2 && without.force === 0, JSON.stringify([soft, without]));
});

test('the bow thruster turns her where she lies, only with the engine on, and does little at speed', () => {
  const turned = (id, { bow, engine = 0, speed = 0, seconds = 8 }) => {
    const boat = launch(id, 0, { x: 0, y: -9000, theta: 0, vx: speed }), ask = { ...bare, gear: { engine, bow } };
    sail(boat, 3, { ...bare, gear: { engine } }); const from = boat.s.theta; sail(boat, seconds, ask);
    return P.wrap(boat.s.theta - from) / D;
  };
  for (const id of ['yacht', 'dinghy']) {
    const port = turned(id, { bow: -1 }), starboard = turned(id, { bow: 1 });
    assert.ok(port > 25 && port < 100, `${id}: ${port.toFixed(0)}° to port in 8 s`);
    assert.ok(starboard < -25 && Math.abs(starboard + port) < 12, `${id}: ${starboard.toFixed(0)}° to starboard`);
    assert.ok(Math.abs(turned(id, { bow: -1, engine: null })) < 6, `${id}: no power without the engine`);
    assert.ok(Math.abs(turned(id, { bow: -1, engine: .6, speed: 3 })) < port / 3, `${id}: weak at speed`);
  }
  // Her water goes the other way than her bow, and no other boat takes the order.
  const { s } = launch('yacht', 0, { x: 0, y: -9000, theta: 0 }), c = sim.profiles.get('yacht');
  s.gear = { engine: { shaft: 0, bow: -1, bowForce: -800 } };
  assert.equal(sim.propWash.streams(s, c).at(-1).z1, 1);
  assert.equal(Gear.sanitize({ bow: 2 }), null); assert.deepEqual(Gear.sanitize({ bow: -.5 }), { bow: -.5 });
});

test('a knock without fenders leaves a scratch; fenders take the same blow until they lie flat', () => {
  const strike = (id, speed, fenders) => {
    const spot = BROADSIDE[id], boat = launch(id, 0, spot), c = sim.profiles.get(id), ask = { ...bare, gear: { fenders } };
    sail(boat, 5, ask);
    // Sails that come down swing boom and cloth to one side, and she turns half a
    // degree the other way. She is laid square to the quay again.
    Object.assign(boat.s, { theta: spot.theta, omega: 0 });
    const gap = Gear.nearestDock(boat.s, c).distance - (fenders ? .4 : .1);
    Object.assign(boat.s, { x: boat.s.x + spot.nx * gap, y: boat.s.y + spot.ny * gap, vx: spot.nx * speed, vy: spot.ny * speed });
    let peak = 0, back = 0, flat = 0, first = null;
    sail(boat, 4, ask, s => {
      peak = Math.max(peak, Math.hypot(s.ground.fx, s.ground.fy));
      back = Math.max(back, -(s.vx * spot.nx + s.vy * spot.ny));
      flat = Math.max(flat, ...(s.ground.fenders?.press || [0]));
      first ??= s.touch && { ...s.touch.last };
    });
    healthy(boat.s);
    return { peak, back, flat, first, touch: boat.s.touch, boat };
  };
  // Half a knot is nothing; a knot marks a light side, and the ferry shrugs.
  for (const [id, speed] of [['dinghy', .5], ['yacht', .5], ['ferry', .5]]) {
    const hard = strike(id, speed, false), soft = strike(id, speed, true);
    assert.ok(!hard.first.soft && hard.touch.marks.length > 0, id);
    assert.ok(soft.first.soft && soft.touch.marks.length === 0, id);
    assert.ok(soft.peak < .5 * hard.peak, id + ' ' + soft.peak + ' ' + hard.peak);
    assert.ok(soft.flat > .3 && soft.flat < .75, id + ' ' + soft.flat);
    // She is pushed off, but never faster than she came.
    assert.ok(soft.back > hard.back && soft.back < .8 * speed, id + ' ' + soft.back);
    for (const hit of [hard, soft]) assert.ok(Math.abs(hit.first.speed - speed) < .15 && ['pier', 'mole', 'quay'].includes(hit.first.against), id + JSON.stringify(hit.first));
    // Half her weight times the speed squared, less what turns her.
    const { mass } = sim.profiles.get(id);
    assert.ok(hard.first.energy <= .5 * mass * speed ** 2 && hard.first.energy > .15 * mass * speed ** 2, id + ' ' + hard.first.energy);
  }
  // Three knots flatten the yacht's fenders, and her side meets the quay after all.
  const [bent, spared] = [strike('yacht', 1.5, false), strike('yacht', 1.5, true)];
  // Her side is widest between two of them and meets it just before they are quite flat.
  // On her painted waterline she lies 8 cm lower, so her deck edge, the widest part,
  // is down among the timber on the quay and meets it at .89 squeeze, not .94.
  assert.ok(spared.flat > .85, spared.flat);
  assert.ok(spared.touch.marks.length && !spared.touch.last.soft);
  // A mark's depth grows with the work done on the hull but stops at 1, and on her
  // painted waterline the timber takes the widest part of her side: both blows
  // reach that. So the work itself tells them apart, the measure the depth is cut from.
  assert.ok(bent.touch.last.energy > 2.5 * spared.touch.last.energy, bent.touch.last.energy + ' ' + spared.touch.last.energy);
  // Marks sit on the side that touched, never more than ten, and they stay.
  assert.ok(bent.touch.marks.every(m => m.side === -1 && Math.abs(m.x) < 6.6 && m.length < 2));
  const before = JSON.stringify(bent.touch.marks);
  Object.assign(bent.boat.s, { x: 0, y: -5000 });
  sail(bent.boat, 5, bare);
  assert.equal(JSON.stringify(bent.touch.marks), before);
  assert.ok(before.length < 900);
  // A gentle touch leaves nothing, and a boat that never touched carries nothing.
  assert.deepEqual(strike('yacht', .1, false).touch.marks, []);
  assert.equal(sail(launch('yacht', 6), 5).touch, undefined);
});

test('every boat with a hard side can be scratched, and the RIB with her tubes cannot', () => {
  for (const c of sim.profiles.ALL) {
    const s = { time: 0 }, hit = { hull: 1, against: 'quay', side: 1, x: .4, across: 0, closing: 2, nx: 0, ny: 1, slide: 0, force: 9e4 };
    for (const [work, count] of [[5, 0], [4000, c.id === 'rib' ? 0 : 1]]) {
      Gear.knock(s, c, { ...hit, work }, 1 / 60); s.time += 5;
      assert.equal(s.touch.marks.length, count, `${c.id}: ${work} J`);
    }
  }
});

test('a boat that bumps in the waves for a minute is not told every time', () => {
  require('../assets/knocks');
  const said = [], teller = new globalThis.TackKnocks.Teller(text => said.push(text));
  const boat = launch('yacht', 12, { ...BROADSIDE.yacht }, { direction: 270, waveHeight: .5, chop: .3, gusts: .2 });
  sail(boat, 60, bare, s => teller.update(s, boat.env));
  assert.ok(boat.s.touch.n > 8, boat.s.touch.n);
  assert.match(said[0], /^Stødte mod broen med \d,\d knob · skrammer i siden$/);
  assert.ok(said.length <= 4, said.join('\n'));
});

test('fenders cannot be put down in a gap that is too narrow until the crew has shoved her off', () => {
  const boat = launch('yacht', 8, quay, { direction: 270 }), narrow = () => Gear.read(boat.s, boat.env).fenders;
  sail(boat, 28, bare);
  let jammed = false;
  sail(boat, 15, { ...bare, gear: { fenders: true } }, s => {
    jammed ||= narrow().jammed;
    if (s.gear.fenders < 1) assert.ok(Math.hypot(s.ground.fx, s.ground.fy) < 60e3);
  });
  assert.ok(jammed);
  assert.equal(narrow().out, 1);
  assert.ok(Gear.nearestDock(boat.s, sim.profiles.get('yacht')).distance > .05);
});

test('a room sends the scratches along, so the others see them too', () => {
  const { RoomSimulation, Sim, roomWeather } = require('../server/room');
  const room = new RoomSimulation(roomWeather({ speed: 0, waveHeight: 0, chop: 0, gusts: 0 }, { windSeed: 2647 }));
  const players = new Map(['a', 'b'].map(id => [id, { id, boat: 'yacht', name: id, ws: true, lastSeq: 0, control: neutral({ steer: 0, trim: 0, crewPose: 1 }), inputAt: 0 }]));
  room.start(players);
  const spawn = { x: -1500, y: -2420, theta: Math.PI / 2 };
  room.spawn(players.get('a'), { ...spawn, vx: 1 }); room.spawn(players.get('b'), { ...spawn, x: spawn.x + 4.3 });
  for (let i = 1; i < 60; i++) room.step(players, i * Sim.fixedDt * 1000);
  const { a, b } = JSON.parse(JSON.stringify(room.packet())).boats;
  for (const boat of [a, b]) {
    assert.equal(boat.touch.last.against, 'boat');
    assert.equal(boat.touch.marks.length, 1);
    assert.ok(JSON.stringify(boat.touch).length < 900);
  }
  assert.deepEqual([a.touch.marks[0].side, b.touch.marks[0].side], [1, -1]);
});

test('two boats meet through the fenders, with equal and opposite pushes', () => {
  const meet = (one, other, speed, fenders) => {
    const [a, b] = [one, other].map(id => launch(id, 0, { theta: Math.PI / 2 }));
    const step = seconds => sail(a, seconds, { ...bare, gear: { fenders } }, () => {
      sim.stepBoat(b.s, { ...bare, difficulty: 'hard', steer: 0, trim: 0 }, b.env, 1 / 60);
      // Hull against hull is reckoned at their centres of mass, for a push above
      // those also rolls a boat about them. Fenders push at the middle of the hull.
      const [ma, mb] = [one, other].map(id => sim.profiles.get(id).mass), of = (s, id) => fenders ? s : sim.contact.load(s, sim.profiles.get(id));
      const sum = key => ma * of(a.s, one)[key] + mb * of(b.s, other)[key];
      const [x, y, was] = [sum('vx'), sum('vy'), a.s.vx], energy = () => ma * (a.s.vx ** 2 + a.s.vy ** 2) + mb * (b.s.vx ** 2 + b.s.vy ** 2);
      const lively = energy(), result = sim.resolveContacts([{ id: 'a', state: a.s }, { id: 'b', state: b.s }]);
      assert.ok(Math.abs(sum('vx') - x) + Math.abs(sum('vy') - y) < 1e-6 * ma, one + other);
      if (result.pairs.length) touched = true; else if (!fenders) assert.equal(energy(), lively);
      jolt = Math.max(jolt, Math.abs(a.s.vx - was));
    });
    let jolt = 0, touched = false;
    Object.assign(b.s, { x: 40 }); step(5);
    const beam = id => sim.profiles.get(id).beam / 2;
    Object.assign(a.s, { x: 0, y: -5000, vx: speed, vy: 0 }); Object.assign(b.s, { x: beam(one) + beam(other) + .35, y: -5000, vx: 0, vy: 0 });
    jolt = 0; touched = false; step(5);
    healthy(a.s); healthy(b.s);
    return { jolt, touched, apart: b.s.x - a.s.x, a: a.s.touch, b: b.s.touch };
  };
  for (const [one, other] of [['yacht', 'yacht'], ['ferry', 'yacht'], ['dinghy', 'yacht']]) {
    const hard = meet(one, other, 1.2, false), soft = meet(one, other, 1.2, true);
    assert.ok(hard.touched && !soft.touched, one + other);
    // The ferry has a rubber edge all round, so her bare hull is not as hard. The
    // yacht lies 8 cm lower on her painted waterline, so that edge meets her higher
    // up: the bare knock is 9 % gentler (0.094 against 0.103 m/s), while the blow
    // through the fenders is as before (0.039), which is .41 of it.
    assert.ok(soft.jolt < (one === 'ferry' ? .45 : .25) * hard.jolt, one + other + soft.jolt + ' ' + hard.jolt);
    assert.ok(hard.b.marks.length && !soft.a.marks.length && !soft.b.marks.length, one + other);
    // Both know it: starboard on the one, port on the other.
    assert.deepEqual([hard.a.last.against, hard.b.last.against, hard.a.last.side, hard.b.last.side], ['boat', 'boat', 1, -1]);
    assert.deepEqual([soft.a.last.soft, soft.b.last.soft], [true, true]);
  }
});

test('she is only made fast when she lies at the quay; otherwise the lines say why', () => {
  const foil = 'Båden rører noget, før den når broen', wind = 'Vinden holder båden fra broen';
  // The foil arm of the AC75 meets the wall under the water, 3 m before her side does.
  for (const [id, spot, direction, speed, why] of [['ac75', BANK, 0, 8, foil], ['yacht', BANK, 180, 18, wind], ['yacht', quay, 90, 18, wind], ['ac72', quay, 0, 8, ''], ['ac75', quay, 270, 8, '']]) {
    const boat = launch(id, speed, { x: spot.x, y: spot.y, theta: spot.theta }, { direction }), c = sim.profiles.get(id);
    let fast = false;
    sail(boat, 40, { ...bare, gear: { berth: true } }, s => {
      if (s.gear.berth?.phase !== 'fast') return;
      fast = true;
      assert.ok(Gear.nearestDock(s, c).distance < 1.2, id);
    });
    const { phase, reason } = Gear.read(boat.s, boat.env).berth;
    assert.equal(fast, !why, id + direction);
    if (!why) assert.equal(reason, '');
    else assert.deepEqual([phase, reason], ['taking', why]);
  }
});

// Alongside the free side of a jetty in Faaborg, with fenders out and the sails down.
const JETTY = { x: -9.7, y: 123.5, theta: P.wrap(Math.atan2(-22.9, -26.7)) };
const moored = (id, wind, direction, start) => launch(id, wind, start, { direction, gusts: .2, waveHeight: .04 + wind * .03, chop: .3, shelter: true });
// How far she moves in the horizontal plane, and how much she rolls.
function drift(boat, seconds, control) {
  const span = [[Infinity, -Infinity], [Infinity, -Infinity], [Infinity, -Infinity]], a = P.axes(boat.s.theta);
  sail(boat, seconds, control, s => [s.x * a.fx + s.y * a.fy, s.x * a.rx + s.y * a.ry, s.heel / D].forEach((v, i) => { span[i][0] = Math.min(span[i][0], v); span[i][1] = Math.max(span[i][1], v); }));
  const [along, across, heel] = span.map(([low, high]) => high - low);
  return { moved: Math.hypot(along, across), heel };
}

test('moored boats drift a little on lines that end at a bollard, a ring or a pile, and hang by their length', () => {
  const ashore = sim.terrain.mooringsOf('faaborg-havn'), control = { ...bare, crewPose: 1, gear: { berth: true, fenders: true } };
  const [ox, oy] = [Math.sin(JETTY.theta), -Math.cos(JETTY.theta)];
  for (const id of ['yacht', 'dinghy']) {
    const boat = moored(id, 4, 250, JETTY), { s, env } = boat;
    sail(boat, 45, control);
    const { phase, lines } = Gear.read(s, env).berth;
    assert.equal(phase, 'fast', id); assert.equal(lines.length, 4);
    for (const line of lines) {
      assert.ok(ashore.some(q => q.x === line.to.x && q.y === line.to.y && q.height === line.to.height), id + JSON.stringify(line.to));
      assert.ok(line.sag > 0 && line.sag < .6, id + line.sag);
    }
    // Never all of them are taut at once.
    assert.ok(Math.max(...lines.map(l => l.sag)) > .05, id);
    // Bow line forward and stern line aft, so they show past the ends of the boat.
    const a = P.axes(s.theta), ahead = line => (line.to.x - s.x) * a.fx + (line.to.y - s.y) * a.fy;
    assert.ok(ahead(lines[0]) > .42 * sim.profiles.get(id).length && ahead(lines[1]) < -.42 * sim.profiles.get(id).length, id);
    // A hand further out every line is straighter, and a hand further in none is.
    const off = k => Gear.read({ ...s, x: s.x + ox * k * lines.side, y: s.y + oy * k * lines.side }, env).berth.lines.map(l => l.sag);
    lines.side = -s.gear.berth.side;
    const out = off(.08), home = off(-.08);
    lines.forEach((l, i) => assert.ok(out[i] < l.sag && home[i] > l.sag, id + i + ' ' + [out[i], l.sag, home[i]]));
    const { moved, heel } = drift(boat, 60, control);
    // The ripples a light breeze raises inside the harbour hardly stir a
    // thirty-two footer; it is the gusts that shift her, by millimetres.
    assert.ok(moved > .004 && moved < .35, id + ' moved ' + moved);
    assert.ok(heel < .5, id + ' rolled ' + heel);
    assert.ok(Math.abs(s.heel / D) < 1 && Math.abs(s.heave) < .2, id + ' lies on her lines, upright and afloat');
  }
});

// The stream of another boat's screw, the same over the whole sea.
const stream = (x, y) => {
  const read = () => ({ height: 0, dx: 0, dy: 0, rise: 0, flowX: x, flowY: y });
  read.water = { crest: 0, streams: [{ live: true }], currentAt: () => ({ x, y }) };
  return read;
};

test('a stream off the quay is named as what holds her out, and one along it lets her make fast', () => {
  const lie = (speed, way) => {
    const boat = launch('yacht', 0, { x: quay.x, y: quay.y, theta: quay.theta });
    boat.env = { ...boat.env, hullWater: stream(speed * way.x, speed * way.y) };
    sail(boat, 3, { ...bare, gear: { berth: true } });
    sail(boat, 90, { ...bare, gear: { berth: true } });
    return Gear.read(boat.s, boat.env).berth;
  };
  const off = lie(2.5, { x: -quay.towards.x, y: -quay.towards.y });
  assert.equal(off.reason, 'Strømmen holder båden fra broen', off.phase);
  const along = lie(.35, { x: -quay.towards.y, y: quay.towards.x });
  assert.equal(along.phase, 'fast', along.reason);
});

test('every boat that can moor is hauled square to the jetty, and only swings a little in the gusts', () => {
  const [ax, ay, bx, by] = [-23.2, 116.5, 3.5, 139.4], len = Math.hypot(bx - ax, by - ay), u = { x: (bx - ax) / len, y: (by - ay) / len };
  for (const id of ['yacht', 'dinghy', 'laser', 'ac75', 'ac72', 'rib']) {
    assert.ok(Gear.has(id, 'berth'), id);
    // She comes in three degrees askew and most of a metre off.
    const c = sim.profiles.get(id), off = 1 + (c.hullOffsets?.at(-1) ?? 0) + sim.profiles.sideBeamAt(c, 0) + .8, k = len * .5;
    const start = { x: ax + u.x * k + u.y * off, y: ay + u.y * k - u.x * off, theta: Math.atan2(-u.y, -u.x) + 3 * D };
    const control = { ...bare, crewPose: 1, gear: { berth: true, fenders: true } }, askew = s => P.wrap(s.theta - Math.atan2(-u.y, -u.x)) / D;
    const lie = (wind, gusts, seconds) => {
      const boat = launch(id, wind, start, { direction: 250, gusts, waveHeight: .04, chop: .2, shelter: true });
      let turned = start.theta;
      // The lines turn her: her heading only moves as fast as she swings.
      const swings = s => { assert.ok(Math.abs(P.wrap(s.theta - turned)) <= Math.abs(s.omega) / 60 + .0008, id + ' is not put straight'); turned = s.theta; };
      sail(boat, seconds - 40, control, swings);
      assert.equal(Gear.read(boat.s, boat.env).berth.phase, 'fast', id);
      const seen = [];
      sail(boat, 40, control, s => { swings(s); seen.push(askew(s)); });
      return { mean: seen.reduce((sum, v) => sum + v, 0) / seen.length, low: Math.min(...seen), high: Math.max(...seen) };
    };
    const calm = lie(2.6, .12, 80);
    // There is open water between the piles now. The wing on an AC72's rudder stands
    // out past her hull and lies against one of them. A Laser is only as long as
    // the piles are apart, and her low sides swing in under the planks.
    // The RIB is light and round, and lies 1.0 to 1.2 degrees off at any minute.
    const most = { ac72: 6, laser: 1.5, rib: 1.4 }[id] || 1;
    // Her sail cannot come down here, and as cloth it pulls and lets go in the light
    // wind: she swings up to 1.8 degrees for a minute at a time, and then lies still.
    const swings = id === 'laser' ? 2 : 1.5;
    assert.ok(Math.abs(calm.mean) < most && calm.high - calm.low < swings, id + ' lies ' + calm.mean.toFixed(2) + ' degrees askew ' + JSON.stringify(calm));
    if (id !== 'yacht' && id !== 'dinghy') continue;
    const gusty = lie(6, .6, 80), swing = gusty.high - gusty.low;
    assert.ok(swing > .02 && swing < 4 && Math.abs(gusty.mean) < 1.5, id + ' swings ' + JSON.stringify(gusty));
  }
});

test('the ferry lies quietly at her quay, on two lines that lift as she drifts off', () => {
  for (const id of ['faaborg-havn', 'bjorno-havn', 'dyreborg-havn']) {
    const ferry = sim.terrain.mooringsOf(id).filter(q => q.ferry);
    assert.deepEqual(ferry.map(q => q.ferry).sort(), [-1, 1], id);
  }
  const port = { x: -24.14, y: 90.19, heading: 1.131 }, control = { motor: { throttle: 0, moor: true } };
  const boat = moored('ferry', 7, 340, { x: port.x, y: port.y, theta: port.heading }), { s, env } = boat;
  sail(boat, 40, control);
  const { lines } = Gear.read(s, env).berth, sag = s => Gear.read(s, env).berth.lines.map(l => l.sag);
  assert.equal(lines.length, 2);
  for (const line of lines) assert.ok(sim.terrain.mooringsOf('faaborg-havn').some(q => q.ferry && q.x === line.to.x && q.y === line.to.y));
  const a = P.axes(s.theta), off = sag({ ...s, x: s.x + a.fx * .05, y: s.y + a.fy * .05 }), home = sag({ ...s, x: s.x - a.fx * .05, y: s.y - a.fy * .05 });
  for (const i of [0, 1]) assert.ok(off[i] < home[i] - .05, off + ' ' + home);
  // She has been told off for rocking: centimetres, and well under half a degree.
  const { moved, heel } = drift(boat, 60, control);
  assert.ok(moved > .005 && moved < .10, 'moved ' + moved);
  assert.ok(heel < .4, 'rolled ' + heel);
});

test('the berth order puts the ferry in her own berth with her own lines', () => {
  const port = { x: -24.14, y: 90.19, heading: 1.131 };
  const boat = launch('ferry', 5, { x: port.x + .5, y: port.y, theta: port.heading });
  sail(boat, 5, { motor: { throttle: 0 }, gear: { berth: true } });
  assert.equal(boat.s.motor.moored, 'faaborg-havn');
  assert.equal(Gear.read(boat.s, boat.env).berth.phase, 'fast');
  sail(boat, 1, { motor: { throttle: 0 }, gear: {} });
  assert.equal(boat.s.motor.moored, null);
});

test('the yacht engine is switched on and off, and drives only while it runs', () => {
  const boat = launch('yacht', 0, { theta: 0 }), read = () => Gear.read(boat.s, boat.env).engine;
  const way = () => Math.hypot(boat.s.vx, boat.s.vy);
  sail(boat, 1, { ...bare, gear: { engine: 1 } });
  assert.ok(read().rpm > 150 && read().rpm < 350 && read().shaft === 0, 'the starter turns the engine before it takes a gear');
  sail(boat, 2, { ...bare, gear: { engine: 0 } });
  assert.deepEqual([read().rpm, read().shaft], [850, 0], 'it idles in neutral');
  assert.ok(way() < .05, 'and neutral does not move her');
  sail(boat, 15, { ...bare, gear: { engine: 1 } });
  const driven = way();
  assert.ok(driven > 1.5);
  sail(boat, 15, { ...bare, gear: { engine: null } });
  assert.equal(boat.s.gear?.engine, undefined, 'off is off');
  assert.ok(way() < driven * .8, 'and she loses her way');
});

test('the yacht makes 7-8 knots under engine and backs slower, with a little prop walk', () => {
  const drive = (engine, seconds = 80) => { const boat = launch('yacht', 0, { theta: 0 }); sail(boat, seconds, { ...bare, gear: { engine } }); return boat.s; };
  const early = way(drive(1, 4)).ahead, full = drive(1), half = drive(.5), back = drive(-1, 50);
  assert.ok(early < 4, String(early));
  assert.ok(way(full).ahead > 7 && way(full).ahead < 8.3, String(way(full).ahead));
  assert.ok(way(half).ahead > 4.5 && way(half).ahead < 6.5, String(way(half).ahead));
  assert.ok(way(back).ahead < -3.5 && way(back).ahead > -6, String(way(back).ahead));
  assert.ok(Math.abs(P.wrap(back.theta)) > 2 * D && Math.abs(P.wrap(back.theta)) < 40 * D, String(back.theta / D));
  assert.ok(Gear.read(full).engine.wash > .2 && Gear.read(full).engine.rpm === 3000);
  const idle = sail({ s: full, env: { ...calm, speed: 0, boatId: 'yacht' } }, 6, { ...bare, gear: { engine: 0 } });
  assert.equal(Gear.read(idle).engine.rpm, 850);
  // The race turns her from a standstill, which the bare rudder cannot.
  const kick = engine => { const boat = launch('yacht', 0, { theta: 0 }); sail(boat, 5, { ...bare, steer: 1, gear: { engine } }); return Math.abs(P.wrap(boat.s.theta)) / D; };
  assert.ok(kick(1) > kick(0) + 3);
});

test('the Racer has a small engine for the harbour: about hull speed ahead, less astern', () => {
  const drive = (engine, seconds = 45) => { const boat = launch('dinghy', 0, { theta: 0 }); sail(boat, seconds, { ...bare, gear: { engine } }); return boat.s; };
  const full = drive(1), half = drive(.5), back = drive(-1);
  // 8.93 m on the water gives a hull speed of 7.3 knots.
  assert.ok(way(full).ahead > 6.3 && way(full).ahead < 7.7, String(way(full).ahead));
  assert.ok(way(half).ahead > 4 && way(half).ahead < 6, String(way(half).ahead));
  assert.ok(way(back).ahead < -2.5 && way(back).ahead > -5, String(way(back).ahead));
  assert.equal(Gear.read(full).engine.rpm, 3200);
  // Neutral only idles, and off is off.
  const idle = drive(0, 10); assert.ok(Math.abs(way(idle).ahead) < .1); assert.equal(Gear.read(idle).engine.rpm, 850);
  sail({ s: full, env: { ...calm, speed: 0, boatId: 'dinghy' } }, 10, { ...bare, gear: { engine: null } });
  assert.equal(full.gear?.engine, undefined);
});

test('the 12 Metre has an auxiliary diesel: 7-8.5 knots ahead, slower astern (owner, 31 Dec)', () => {
  const drive = (engine, seconds = 90) => { const boat = launch('12metre', 0, { theta: 0 }); sail(boat, seconds, { ...bare, gear: { engine } }); return boat.s; };
  const full = drive(1), back = drive(-1, 60);
  // 13.7 m on the water gives a hull speed of about 9 knots; an auxiliary pushes her to 7-8.5.
  assert.ok(way(full).ahead > 7 && way(full).ahead < 8.5, String(way(full).ahead));
  assert.ok(way(back).ahead < -2.5 && way(back).ahead > -6, String(way(back).ahead));
  assert.equal(Gear.read(full).engine.rpm, 2800);
  const idle = drive(0, 10); assert.ok(Math.abs(way(idle).ahead) < .1);
});

test('rolling the headsail in takes speed and heel away steplessly', () => {
  for (const id of ['yacht', 'dinghy']) {
    const speeds = [0, .4, .8, 1].map(furl => {
      const boat = under(id, 7, 75, 3), steer = hold(heading(75));
      sail(boat, 32, s => ({ steer: steer(s), steerDigital: false, sheetTarget: .6, crewPose: 3, crew: 1, gear: { furl } }));
      assert.ok(Math.abs(boat.s.sail.jib.area - sim.profiles.get(id).jibArea * (1 - furl)) < 1e-6);
      return way(boat.s).ahead;
    });
    // The last fifth of the jib is worth very little: .051 kn on the Racer floating
    // high, .049 on her painted waterline, where she heels .3 degrees more.
    for (let i = 1; i < speeds.length; i++) assert.ok(speeds[i] < speeds[i - 1] - .045, id + ' ' + speeds);
  }
});

test('letting go stops and rights her, and the old trim comes back', () => {
  for (const id of ['laser', 'dinghy', 'yacht']) {
    const boat = under(id, 7, 60, 3), steer = hold(heading(60)), ask = s => ({ steer: steer(s), steerDigital: false, crewPose: id === 'laser' ? 2 : 1, crew: 1 });
    sail(boat, 12, s => ({ ...ask(s), sheetTarget: .6 }));
    const before = way(boat.s).ahead, heel = Math.abs(boat.s.heel);
    // Ten tonnes of yacht carry their way longer than a dinghy does.
    sail(boat, id === 'yacht' ? 25 : 14, s => ({ ...ask(s), gear: { release: true } }));
    assert.equal(boat.s.sheet, 0);
    // Cloth that flogs takes the wind for a moment at every beat, so ask for a second.
    let luff = 0;
    sail(boat, 1, s => { luff += s.sail.main.luff / 60; return { ...ask(s), gear: { release: true } }; });
    assert.ok(luff > .6, id + ' blafrer ' + luff);
    assert.ok(way(boat.s).ahead < before * .6, id);
    if (id !== 'laser') assert.ok(Math.abs(boat.s.heel) < heel * .6, id);
    sail(boat, 10, ask);
    assert.ok(Math.abs(boat.s.sheet - .6) < .02, id + ' ' + boat.s.sheet);
  }
});

test('the big foilers also stop when the sheets are let go', () => {
  for (const id of ['ac75', 'ac72']) for (const angle of [60, 80]) {
    const boat = under(id, 6, angle, 3), steer = hold(heading(angle)), ask = s => ({ steer: steer(s), steerDigital: false, crewPose: 1, crew: 1 });
    sail(boat, 10, s => ({ ...ask(s), sheetTarget: .5 }));
    const before = way(boat.s).ahead;
    sail(boat, 30, s => ({ ...ask(s), gear: { release: true } }));
    assert.ok(way(boat.s).ahead < before * .5, `${id} ${angle} ${before} ${way(boat.s).ahead}`);
  }
});

test('hove to she lies by herself, 45-68 degrees off, drifting 1-2 knots', () => {
  // The Racer has 66 square metres on two tonnes: above 9 m/s she is reefed first.
  for (const id of ['yacht', 'dinghy']) for (const wind of [6, id === 'yacht' ? 11 : 9]) for (const side of [1, -1]) {
    const boat = under(id, wind, 45 * side, 2.5, .8);
    sail(boat, 5, { sheetTarget: .8, crewPose: 1 });
    const seen = [];
    sail(boat, 90, { sheetTarget: .8, crewPose: 1, gear: { heaveTo: true } }, (s, t) => { if (t > 55) seen.push([Math.abs(s.wind.twa) / D, way(s).speed]); });
    const label = [id, wind, side, seen.at(-1)].join(' ');
    assert.ok(seen.every(([angle]) => angle > 45 && angle < 68), label);
    assert.ok(seen.every(([, speed]) => speed > .5 && speed < 2.1), label);
    assert.ok(boat.s.sail.jib.angle * boat.s.wind.awa > 0, 'fokken er ikke bak');
    assert.equal(Gear.read(boat.s).heaveTo.settled, true, label);
  }
});

test('the preventer stops an accidental gybe and carries the backed sail', () => {
  const byTheLee = preventer => {
    const boat = under('yacht', 9, 165, 3, 0);
    sail(boat, 5, { sheetTarget: 0, gear: { preventer } });
    const side = Math.sign(boat.s.boom);
    let load = 0;
    sail(boat, 22, s => ({ sheetTarget: 0, gear: { preventer }, steerDigital: false, steer: Math.max(-1, Math.min(1, 2 * P.wrap(s.wind.twa + 100 * D))) }),
      s => { load = Math.max(load, Gear.read(s).preventer.load); });
    return { gybed: Math.sign(boat.s.boom) !== side, count: boat.s.gybeCount, load };
  };
  assert.deepEqual([byTheLee(false).gybed, byTheLee(false).load], [true, 0]);
  const held = byTheLee(true);
  assert.equal(held.gybed, false);
  assert.equal(held.count, 0);
  assert.ok(held.load > 200, String(held.load));
});

test('kicker and traveller trade twist, boom angle and power', () => {
  const trim = (id, gear) => {
    // Only a full sail is held by sheet and kicker. At 60 degrees and this much
    // sheet the Racer's jib backwinds her cloth so it hangs loose, so she reaches.
    const course = id === 'dinghy' ? 90 : 60, boat = under(id, 6, course, 3, .7), steer = hold(heading(course));
    sail(boat, 14, s => ({ steer: steer(s), steerDigital: false, sheetTarget: .7, crewPose: 2, crew: 1, gear }));
    return { twist: boat.s.rig.twist / D, boom: boat.s.boom / D, heel: Math.abs(boat.s.heel) / D };
  };
  for (const id of ['laser', 'dinghy', 'yacht']) {
    const loose = trim(id, { vang: 0 }), usual = trim(id, {}), hard = trim(id, { vang: 1 });
    assert.ok(loose.twist > usual.twist + 4 && hard.twist < usual.twist - 1, id);
  }
  for (const id of ['dinghy', 'yacht']) {
    const port = trim(id, { traveller: -1 }), middle = trim(id, {}), starboard = trim(id, { traveller: 1 });
    assert.ok(port.boom < middle.boom - 4 && starboard.boom > middle.boom + 4, id);
  }
});

test('the pilot holds a course and a wind angle, and lets go when the sailor steers', () => {
  for (const id of ['yacht', 'ferry']) {
    const boat = under(id, 8, 70, 3), rest = { sheetTarget: .6, motor: id === 'ferry' ? { throttle: .6 } : undefined };
    const course = P.wrap(heading(70) + 40 * D);
    for (const pilot of [{ mode: 'course', value: course }, { mode: 'wind', value: 60 * D }]) {
      sail(boat, 45, { ...rest, gear: { pilot } });
      let error = 0;
      sail(boat, 15, { ...rest, gear: { pilot } }, s => { error = Math.max(error, Math.abs(P.wrap(pilot.mode === 'course' ? s.theta - pilot.value : s.wind.twa - pilot.value)) / D); });
      assert.ok(error < 3, id + ' ' + pilot.mode + ' ' + error);
      assert.equal(Gear.read(boat.s).pilot.mode, pilot.mode);
    }
    const pilot = { mode: 'wind', value: 60 * D };
    sail(boat, .1, { ...rest, steer: .5, gear: { pilot } });
    assert.deepEqual([Gear.read(boat.s).pilot.mode, Gear.read(boat.s).pilot.dropped], ['off', 'hand']);
    sail(boat, 2, { ...rest, gear: { pilot } });
    assert.equal(Gear.read(boat.s).pilot.mode, 'off', 'must be asked again');
    sail(boat, .1, { ...rest, gear: {} });
    sail(boat, .1, { ...rest, gear: { pilot } });
    assert.equal(Gear.read(boat.s).pilot.mode, 'wind');
  }
});

test('the yacht takes a buoy at low speed and swings to it', () => {
  const buoy = Gear.buoys[0], at = { x: buoy.x + 1, y: buoy.y - 9, theta: Math.PI / 2 };
  const boat = launch('yacht', 8, at);
  assert.ok(Gear.available(boat.s, boat.env, 'mooring').ok);
  assert.equal(Gear.available(launch('yacht', 8, { ...at, vy: 1.5 }).s, {}, 'mooring').reason, 'For høj fart til at fange bøjen');
  assert.equal(Gear.available(launch('yacht', 8).s, {}, 'mooring').reason, 'For langt fra bøjen');
  sail(boat, 60, { ...bare, gear: { mooring: true } });
  let far = 0, turned = 0;
  // The wind veers a quarter, and she follows it round.
  boat.env.direction = 90;
  sail(boat, 120, { ...bare, gear: { mooring: true } }, (s, t) => { if (t > 80) { far = Math.max(far, Gear.read(s).mooring.distance); turned = Math.max(turned, Math.abs(s.wind.twa) / D); } });
  assert.ok(far < 4 && turned < 45, far + ' ' + turned);
  sail(boat, 1, { ...bare, gear: {} });
  assert.equal(Gear.read(boat.s).mooring.phase, 'free');
  for (const b of Gear.buoys) {
    assert.ok(sim.terrain.heightAt(b.x, b.y) < -4, b.name);
    assert.ok(sim.terrain.dockClear(b.x, b.y, 18), b.name);
  }
});

const everything = { board: .3, rudderUp: true, anchor: true, rode: 45, vang: .2, traveller: -.6, engine: .4, furl: .5, fenders: true };
test('a snapshot in the middle of a movement carries on exactly, and a new boat starts clean', () => {
  for (const id of BOATS) {
    const boat = launch(id, 6, { ...anchorage, theta: heading(40) });
    sail(boat, 7, { gear: everything });
    const copy = { env: boat.env, s: structuredClone(boat.s) };
    // The Laser's cloth is not in the snapshot. The boat that takes it over keeps
    // the cloth it had itself at that moment, as the game does online.
    const cloth = twin => { if (sim.cloth.has(boat.s)) sim.cloth.give(twin, sim.cloth.copy(sim.cloth.of(boat.s))); };
    cloth(copy.s);
    sail(boat, 6, { gear: everything });
    sail(copy, 6, { gear: everything });
    assert.deepEqual([copy.s.x, copy.s.y, copy.s.theta, copy.s.heel, copy.s.gear], [boat.s.x, boat.s.y, boat.s.theta, boat.s.heel, boat.s.gear], id);
    // Rounded as on the wire, it stays within a hand's breadth.
    const sent = { env: boat.env, s: JSON.parse(JSON.stringify(boat.s, (key, v) => typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v)) };
    cloth(sent.s);
    sail(boat, 2, { gear: everything }); sail(sent, 2, { gear: everything });
    assert.ok(Math.hypot(sent.s.x - boat.s.x, sent.s.y - boat.s.y) < .05, id);
    assert.deepEqual(Gear.orders(boat.s), everything);
    for (const next of BOATS) {
      const fresh = launch(next, 6, anchorage);
      sail(fresh, .5, { gear: everything });
      healthy(fresh.s); Gear.read(fresh.s, fresh.env);
      sail(fresh, .5, {});
      healthy(fresh.s);
    }
    healthy(boat.s);
  }
});

test('orders from the network are cleaned, bounded and stopped when nobody is there', () => {
  assert.deepEqual(Gear.sanitize({ board: .5, anchor: true, pilot: { mode: 'course', value: 7 }, sneaky: 1, furl: null }),
    { board: .5, anchor: true, pilot: { mode: 'course', value: P.wrap(7) } });
  for (const bad of [[], 'x', { board: 2 }, { engine: NaN }, { anchor: 1 }, { rode: 1e9 }, { pilot: { mode: 'home' } }, { pilot: { mode: 'wind', value: Infinity } }]) assert.equal(Gear.sanitize(bad), null, JSON.stringify(bad));
  const left = neutral({ steer: 1, gear: { engine: 1, anchor: true } });
  assert.deepEqual(left.gear, { engine: 0, anchor: true });
  assert.equal(neutral({}).gear, undefined);
});
