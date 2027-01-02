/* Computer boats in a race sailed alone: the choice in the race menu, the
 * worker that sails them, and their place in the picture, on the chart and in
 * the standings. They are drawn as the boats of a shared race are. */
(() => {
'use strict';
const Sim = globalThis.TackSimulation, script = document.currentScript.src;
const KEY = 'tack.rivals', ME = 'me';
const choice = { count: 4, level: 'medium' };
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved && Number.isInteger(saved.count) && saved.count >= 0 && saved.count <= 8) choice.count = saved.count;
  if (saved && ['easy', 'medium', 'hard'].includes(saved.level)) choice.level = saved.level;
} catch {}

// The two choices beside the boat and the course in the race menu.
function menu() {
  const options = document.querySelector('#racePreview .race-options');
  if (!options) return;
  for (const [id, title, key, rows] of [
    ['rivalCount', 'Computerbåde', 'count', [0, 1, 2, 3, 4, 5, 6, 7, 8].map(n => [n, n ? String(n) : 'Ingen'])],
    ['rivalLevel', 'De er', 'level', [['easy', 'Lette'], ['medium', 'Mellem'], ['hard', 'Svære']]]
  ]) {
    const label = document.createElement('label'), select = document.createElement('select');
    label.textContent = title; select.id = id;
    for (const [value, text] of rows) select.add(new Option(text, value));
    select.value = choice[key];
    select.onchange = () => {
      choice[key] = key === 'count' ? Number(select.value) : select.value;
      try { localStorage.setItem(KEY, JSON.stringify(choice)); } catch {}
    };
    label.append(select); options.append(label);
  }
}

let worker = null, run = 0, game = null, fleet = null, last = null, sentAt = -Infinity, gun = 0, ghosts = new Map(), info = null;

function stop() {
  run++; practice = null;
  worker?.terminate(); worker = null; last = null; info = null; ghosts = new Map();
  fleet?.clear(); fleet = null;
}

const pose = s => ({ x: s.x, y: s.y, vx: s.vx, vy: s.vy, theta: s.theta, heel: s.heel, pitch: s.pitch || 0, heave: s.heave || 0, omega: s.omega, boatId: s.boatId });
const worldOf = s => ({ time: s.time, boatId: s.boatId, seaState: s.seaState, seaStateRate: s.seaStateRate, waveProfile: s.waveProfile, windClimate: s.windClimate });
const gunOf = (s, course) => course.phase === 'countdown' || course.time <= 0 ? s.time + course.countdown : s.time - course.time;
// What the boat was measured to do in a wind, kept for the next race in that
// wind: measuring takes a slow machine longer than the countdown. A new
// release measures again.
const NUMBERS = 'tack.rivals.numbers';
// The release's revision is a hash of the page and all its files; a page
// without one (opened from disk) keeps nothing.
const numbersKey = (boatId, env) => {
  const revision = globalThis.document?.querySelector?.('meta[name="fri-vind-revision"]')?.content;
  return revision ? [revision, boatId, Math.round(Math.max(2, env.speed || 6) * 2) / 2].join('|') : null;
};
function readNumbers(key) { try { return key && JSON.parse(localStorage.getItem(NUMBERS) || '{}')[key] || null; } catch { return null; } }
function keepNumbers(key, numbers) {
  if (!key) return;
  try {
    const all = JSON.parse(localStorage.getItem(NUMBERS) || '{}'), rev = key.split('|')[0];
    for (const old of Object.keys(all)) if (old.split('|')[0] !== rev) delete all[old];
    all[key] = numbers; localStorage.setItem(NUMBERS, JSON.stringify(all));
  } catch {}
}
// What the worker needs of the weather, without what cannot be sent.
const weather = env => { const { lee, marks, boatWater, hullWater, sharedSea, ...plain } = env; return plain; };

/* `bridge` gives the scene, the weather and the player's boat, as the shared
 * race's fleet is given them. */
// Whether computer boats sail with this boat.
const sails = boat => !!choice.count && !!boat && boat.kind !== 'motor' && !boat.squareSail && !globalThis.TackRegion?.world && !!globalThis.Worker;
// How many start, the player included, so the line is laid long enough.
const starters = boatId => sails(Sim.profiles.get(boatId)) ? choice.count + 1 : undefined;

function start(bridge, course) {
  stop();
  game = { bridge, course };
  const state = bridge.state(), boat = Sim.profiles.get(state.boatId);
  // Nor a square sail: the helm knows only how to beat under fore-and-aft canvas.
  if (!sails(boat)) return;
  const url = new URL('rival-worker.js', script);
  if (globalThis.TackRequireArchipelagoFields) url.searchParams.set('fields', 'precomputed');
  try { worker = new Worker(url); } catch { return; }
  const id = run, key = numbersKey(state.boatId, bridge.env());
  fleet = new globalThis.FriVindFleet({ scene: bridge.scene, env: bridge.env, state: bridge.state, lee: bridge.lee,
    limit: bridge.limit, results() {}, weather() {}, race() {}, free() {}, correct() {}, wait() {}, enter() {}, lobby() {} }, () => {});
  const { NAMES, COLOURS } = globalThis.TackRivals;
  Object.assign(fleet, { budget: true, inWorld: true, session: 'rivals', id: ME, host: true, phase: 'race',
    players: [{ id: ME, name: 'Dig', boat: state.boatId }, ...Array.from({ length: choice.count }, (_, i) => (
      { id: 'rival' + (i + 1), name: NAMES[i], color: COLOURS[i], boat: state.boatId }))] });
  worker.onmessage = ({ data }) => {
    if (id !== run) return;
    if (data.type === 'rivals-failed') { globalThis.TackCrashLog?.record('contained', data.message, { part: 'computerbåde' }); stop(); return; }
    if (data.numbers && !info?.measured) keepNumbers(key, data.numbers);
    info = data; last = performance.now();
    fleet.receive({ time: data.time, serial: 1, mode: 'course', boats: data.boats, races: data.races, acks: {}, results: [] });
  };
  worker.onerror = () => { if (id === run) stop(); };
  sentAt = state.time;
  gun = gunOf(state, course);
  worker.postMessage({ action: 'start', run: id, boatId: state.boatId, count: choice.count, level: choice.level,
    env: weather(bridge.env()), model: course.model, world: worldOf(state), gunTime: gun, numbers: readNumbers(key) });
}

/* The lesson's practice boat (lessons.js): one boat who keeps
 * such a course and speed that the two meet unless the player keeps clear. Her rig is
 * sailed by the physics; where she goes is laid down here. */
let practice = null;
const PRACTICE = 'practice';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function meet(bridge, { theta, pace }) {
  stop();
  const state = bridge.state(), boat = Sim.profiles.get(state.boatId);
  game = { bridge, course: null };
  fleet = new globalThis.FriVindFleet({ scene: bridge.scene, env: bridge.env, state: bridge.state, lee: bridge.lee,
    limit: bridge.limit, results() {}, weather() {}, race() {}, free() {}, correct() {}, wait() {}, enter() {}, lobby() {} }, () => {});
  Object.assign(fleet, { budget: true, inWorld: true, session: 'practice', id: ME, host: true, phase: 'race',
    players: [{ id: ME, name: 'Dig', boat: state.boatId }, { id: PRACTICE, name: 'Øvebåden', color: '#f2b233', boat: state.boatId }] });
  // Far enough off to be read and answered: some seconds of sailing.
  const far = Math.max(45, Math.min(boat.kind === 'foiler' ? 120 : 70, boat.length * 5)), mine = { x: Math.cos(state.theta), y: Math.sin(state.theta) };
  const hers = { x: Math.cos(theta), y: Math.sin(theta) }, cross = { x: state.x + mine.x * far, y: state.y + mine.y * far };
  const at = pace ? { x: state.x + mine.x * far * .7, y: state.y + mine.y * far * .7 }
    : { x: cross.x - hers.x * far, y: cross.y - hers.y * far };
  const initial = { ...at, theta, vx: hers.x * 1.5, vy: hers.y * 1.5, time: state.time, crewPose: 2 };
  initial.crewSide = Sim.physics.windwardCrewSide(Sim.physics.windForState(initial, { ...bridge.env(), boatId: state.boatId })) || -1;
  const other = Sim.createBoat(state.boatId, initial, { ...bridge.env(), boatId: state.boatId });
  Sim.alignSpawn(other, state, true);
  practice = { other, theta, pace, boat, far, from: state.theta, at, speed: 1.5, own: 2, turned: false, clear: 0, closest: Infinity, result: {}, ticks: 0 };
  show();
}
function show() {
  const s = practice.other;
  fleet.receive({ time: s.time, serial: 1, mode: 'course', boats: { [PRACTICE]: { ...s, rig: s.rig && { ...s.rig } } }, races: null, acks: {}, results: [] });
}
// Gap between the two hulls, each taken as a line from stern to bow.
function gap(a, b, length) {
  let least = Infinity;
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    const p = i * length / 8, q = j * length / 8;
    least = Math.min(least, Math.hypot(a.x + Math.cos(a.theta) * p - b.x - Math.cos(b.theta) * q, a.y + Math.sin(a.theta) * p - b.y - Math.sin(b.theta) * q));
  }
  return least;
}
function practiseStep(me) {
  const q = practice, s = q.other, dt = Sim.fixedDt, P = Sim.physics, env = { ...game.bridge.env(), boatId: s.boatId, helmHold: false };
  const wind = P.windForState(s, env), awa = Math.abs(wind.awa ?? 0), c = q.boat;
  const sheet = Math.max(0, Math.min(1, (c.boomMax - Math.max(c.boomMin, Math.min(c.boomMax, awa - 16 * Math.PI / 180))) / Math.max(1e-6, c.boomMax - c.boomMin)));
  const x = s.x, y = s.y;
  Sim.stepFleetBoat(s, { steer: 0, trim: Math.max(-1, Math.min(1, (sheet - s.sheet) * 5)), sheetTarget: sheet, trimFast: true, trimKey: 0,
    crewPose: 2, crew: P.windwardCrewSide(wind) || 0, difficulty: 'easy' }, { ...env, difficulty: 'easy' }, dt, me, me.time * 1000);
  const v = Math.max(1, Math.hypot(me.vx, me.vy));
  q.own += (v - q.own) * Math.min(1, dt);
  q.turned ||= Math.abs(wrap(me.theta - q.from)) > 12 * Math.PI / 180;
  const hers = { x: Math.cos(q.theta), y: Math.sin(q.theta) };
  // Until she gives way, the other is held on a collision course: at the
  // player's speed and on a steady bearing, so that only a turn away or no way
  // on keeps them apart. Once she has, the other gets on, and there is room to
  // pass behind.
  let vx = hers.x * q.speed, vy = hers.y * q.speed;
  if (q.pace) { q.speed = q.own * q.pace; vx = hers.x * q.speed; vy = hers.y * q.speed; }
  else if (!q.turned) {
    const d = Math.max(.1, Math.hypot(me.x - x, me.y - y)), nx = (me.x - x) / d, ny = (me.y - y) / d;
    const closing = Math.max(.3 * v, -2 * (me.vx * nx + me.vy * ny));
    vx = me.vx + closing * nx; vy = me.vy + closing * ny;
    q.speed = Math.min(1.5 * q.own, Math.hypot(vx, vy));
    const k = q.speed / Math.max(.01, Math.hypot(vx, vy)); vx *= k; vy *= k;
  } else { q.speed = Math.max(q.speed, q.own * 1.3); vx = hers.x * q.speed; vy = hers.y * q.speed; }
  Object.assign(s, { x: x + vx * dt, y: y + vy * dt, theta: q.theta, vx, vy, omega: 0, time: me.time });
  const apart = Math.hypot(s.x - me.x, s.y - me.y);
  q.closest = Math.min(q.closest, apart);
  if (!q.result.failed && !q.result.gave) {
    const past = (s.x - q.at.x) * hers.x + (s.y - q.at.y) * hers.y, ahead = (me.x - s.x) * hers.x + (me.y - s.y) * hers.y;
    const done = q.pace ? ahead > c.length * 1.5 || apart > q.far * 1.5
      : apart > q.closest + c.length * 1.5 && q.closest < q.far * .9 || past > q.far + c.length * 4;
    // Or she has turned, and the umpire's own rules find her clear for a while.
    const pose = b => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, heading: b.theta, length: c.length, boomSide: (b.boom || 0) > 0 ? 'starboard' : 'port' });
    const w = P.windForState(me, env), ruling = globalThis.TackRaceRules.rightOfWay(pose(me), pose(s), { windFrom: Math.atan2(-w.vy, -w.vx) });
    q.clear = q.turned && (ruling.keepClear !== 'a' || ruling.action === 'hold') ? q.clear + dt : 0;
    if (gap(me, s, c.length) < Math.max(.8, c.beam * .8)) q.result = { failed: 'hit' };
    else if (q.clear > 2) q.result = { gave: true };
    else if (done) q.result = q.turned ? { gave: true } : { failed: 'missed' };
  }
  if (++q.ticks % 3 === 0) show();
}
// The lesson is over: her boat goes. A race's boats are left alone.
function part() { if (practice) stop(); }

// After each step of the player's boat.
function step() {
  if (practice) { practiseStep(game.bridge.state()); return; }
  if (!worker) return;
  const { bridge, course } = game, state = bridge.state();
  collide(state);
  if (state.time - sentAt < Sim.fixedDt * 2.5 && state.time >= sentAt) return;
  sentAt = state.time;
  const id = run;
  // The player's race clock stops at the finish; the gun stays where it was.
  if (!course.finished) gun = gunOf(state, course);
  worker.postMessage({ action: 'advance', run: id, env: weather(bridge.env()), world: worldOf(state), gunTime: gun,
    player: pose(state), lee: Sim.cloth.lees([state]) });
}

// The player meets those close by. The worker moves them, this moves her.
function collide(state) {
  if (!info) return;
  const reach = Sim.profiles.get(state.boatId).length * 2 + 4, entries = [{ id: ME, state }];
  for (const [id, other] of fleet.boats) {
    const age = Math.min(.15, Math.max(0, state.time - info.time));
    const x = other.x + other.vx * age, y = other.y + other.vy * age;
    if (Math.hypot(x - state.x, y - state.y) > reach) continue;
    let ghost = ghosts.get(id);
    if (!ghost) ghosts.set(id, ghost = {});
    Object.assign(ghost, pose(other), { x, y, boom: other.boom, boatId: other.boatId });
    entries.push({ id, state: ghost });
  }
  if (entries.length > 1) Sim.resolveContacts(entries);
}

function render(dt) { fleet?.render(dt); }

// The shape of a shared race, for the standings and the chart.
function crowd() {
  if (!fleet) return null;
  return { id: ME, players: fleet.players, boats: fleet.boats, races: { ...fleet.races, [ME]: game.course }, mapBoats: () => fleet.mapBoats() };
}

menu();
globalThis.TackRivalView = { start, stop, meet, part,
  get met() { return practice?.result; }, step, render, choice, starters,
  get crowd() { return crowd(); },
  // Some computer boat is still out on the course.
  get racing() { return !!worker && Object.values(fleet?.races ?? {}).some(race => !race.finished); },
  // Only the boats drawn in full disturb the water.
  get peers() { return fleet ? [...fleet.boats].filter(([id]) => !fleet.lites.get(id)?.root.visible).map(([, s]) => s) : []; }, get info() { return info; }, get fleet() { return fleet; } };
})();
