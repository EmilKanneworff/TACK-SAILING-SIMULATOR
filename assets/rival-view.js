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
  run++;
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

// After each step of the player's boat.
function step() {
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
globalThis.TackRivalView = { start, stop, step, render, choice, starters,
  get crowd() { return crowd(); },
  // Some computer boat is still out on the course.
  get racing() { return !!worker && Object.values(fleet?.races ?? {}).some(race => !race.finished); },
  // Only the boats drawn in full disturb the water.
  get peers() { return fleet ? [...fleet.boats].filter(([id]) => !fleet.lites.get(id)?.root.visible).map(([, s]) => s) : []; }, get info() { return info; }, get fleet() { return fleet; } };
})();
