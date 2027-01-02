/* The island ferries out on their lines (simulation/ferry-lines.js), in the
 * picture and in the way. Where each is follows from the clock alone, so every
 * window shows her in the same place without a word between them. They are
 * drawn as the boats of a shared race are (fleet.js), and the player meets them
 * as she meets those: the ferry keeps her timetable and gives way to nobody.
 * A line whose boat the player sails, or another player, is left out: that
 * ferry is theirs. */
(() => {
'use strict';
const Sim = globalThis.TackSimulation, ME = 'me';
const KNOT = .514444;

let game = null, fleet = null, states = new Map(), ghosts = new Map(), shown = [];

function stop() {
  blasts.clear();fleet?.resetWorld?.(); fleet = null; game = null; states = new Map(); ghosts = new Map(); shown = [];
}

// Boats sailed by people: the player, and in a shared game the others too.
function sailed(state) {
  const others = globalThis.FriVindLobby?.fleet?.inWorld ? [...globalThis.FriVindLobby.fleet.boats.values()].map(s => s.boatId) : [];
  return [state.boatId, ...others];
}

// At every start of the game; the fleet that draws them is made at the first step.
function start(bridge) {
  stop();
  if (globalThis.TackFerryLines && globalThis.FriVindFleet) game = { bridge };
}
function make() {
  const Lines = globalThis.TackFerryLines, bridge = game.bridge;
  fleet = new globalThis.FriVindFleet({ scene: bridge.scene, env: bridge.env, state: bridge.state, lee() {},
    limit: bridge.limit, results() {}, weather() {}, race() {}, free() {}, correct() {}, wait() {}, enter() {}, lobby() {} }, () => {});
  Object.assign(fleet, { budget: true, inWorld: true, session: 'ferries', id: ME, host: true, phase: 'race',
    players: [{ id: ME, name: 'Dig', boat: bridge.state().boatId },
      ...Lines.LINES.map(line => ({ id: 'ferry-' + line.id, name: line.name, color: '#ffffff', boat: line.boat }))] });
}

// Her pose and her gear as the ferry's own drawing reads them (ferry-model.js).
function dress(id, at, env) {
  let s = states.get(id);
  if (!s || s.boatId !== at.boat) { s = Sim.createBoat(at.boat, { x: at.x, y: at.y, theta: at.theta, vx: 0, vy: 0 }, env); states.set(id, s); }
  const line = globalThis.TackFerryLines.LINES.find(l => l.id === at.line), ramp = globalThis.SailingFerry?.RAMP?.seconds || 9;
  Object.assign(s, { x: at.x, y: at.y, theta: at.theta, vx: at.vx, vy: at.vy, omega: 0, time: game.bridge.state().time });
  // Her bridge as a skipper works it, through the ferry's own engine, gate and
  // lines (ferry.js): the lever by the way she makes, lines on alongside, the
  // ramp down once she lies still and up again before she goes. The passengers
  // come and go at the quay as they do on the player's ferry.
  const F = globalThis.SailingFerry, c = Sim.profiles.get(at.boat), lying = !!at.alongside, since = at.since ?? 0;
  const way = Math.hypot(at.vx, at.vy), cruise = (line?.knots || 8) * KNOT;
  const motor = { throttle: lying ? 0 : Math.max(.15, Math.min(1, way / cruise)), moor: lying && at.leaves > 2,
    ramp: lying && since > 6 && at.leaves > ramp + 5, horn: horn(id, at, s) };
  // After a jump in the clock (a page left in the background) she is where the
  // clock says, and lies at no quay she has left.
  if (s.motor?.moored && s.motor.moored !== at.alongside) s.motor.moored = null;
  if (F && c) { F.prepare(s, c, { motor }, Sim.fixedDt); s.motor.thrust = (s.motor.shaft || 0) * 15900; }
  return s;
}
// One long blast as she leaves the quay; five short ones when a boat lies in
// her way close ahead and does not get out of it (the rules of the road).
const blasts = new Map();
function horn(id, at, s) {
  if (at.alongside) return at.leaves > 0 && at.leaves < 4;
  const player = game.bridge.state(), t = player.time, b = blasts.get(id) || { until: -1, next: -1 };
  blasts.set(id, b);
  const dx = player.x - at.x, dy = player.y - at.y, ahead = dx * Math.cos(at.theta) + dy * Math.sin(at.theta), aside = Math.abs(-dx * Math.sin(at.theta) + dy * Math.cos(at.theta));
  if (t >= b.next && ahead > 0 && ahead < 70 && aside < 12 && Math.hypot(at.vx, at.vy) > .8) { b.from = t; b.until = t + 5; b.next = t + 20; }
  return t < b.until && (t - b.from) % 1 < .55;
}

// After each step of the player's boat.
function step() {
  if (!game || !game.bridge.scene()) return;
  if (!fleet) make();
  const Lines = globalThis.TackFerryLines, state = game.bridge.state(), env = game.bridge.env();
  const list = Lines.all(Lines.clock(), sailed(state)), boats = {};
  shown = list;
  for (const at of list) boats['ferry-' + at.line] = dress('ferry-' + at.line, at, env);
  fleet.receive({ time: state.time, serial: 1, mode: 'course', boats, races: {}, acks: {}, results: [] });
  collide(state, boats);
}

// The player meets a ferry close by. The clock moves the ferry; this moves her.
function collide(state, boats) {
  const reach = Sim.profiles.get(state.boatId).length + 40, entries = [{ id: ME, state }];
  for (const [id, s] of Object.entries(boats)) {
    if (Math.hypot(s.x - state.x, s.y - state.y) > reach) continue;
    let ghost = ghosts.get(id);
    if (!ghost) ghosts.set(id, ghost = {});
    Object.assign(ghost, { x: s.x, y: s.y, theta: s.theta, vx: s.vx, vy: s.vy, omega: 0, heel: 0, pitch: 0, heave: 0, boatId: s.boatId, time: state.time });
    entries.push({ id, state: ghost });
  }
  if (entries.length > 1) Sim.resolveContacts(entries);
}

function render(dt) { fleet?.render(dt); }

globalThis.TackFerryTraffic = { start, stop, step, render,
  get fleet() { return fleet; }, get shown() { return shown; },
  // Only the ferries drawn in full disturb the water.
  get peers() { return fleet ? [...fleet.boats].filter(([id]) => !fleet.lites.get(id)?.root.visible).map(([, s]) => s) : []; } };
})();
