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
  fleet?.resetWorld?.(); fleet = null; game = null; states = new Map(); ghosts = new Map(); shown = [];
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
  const m = s.motor;
  if (m) {
    const lying = !!at.alongside, since = at.since ?? 0;
    // Lines on as she comes alongside; the ramp down after them, up before she goes.
    m.moored = lying ? at.alongside : null;
    m.ramp = lying ? Math.max(0, Math.min(1, (since - 4) / ramp, (at.leaves - 4) / ramp)) : 0;
    m.rampOrder = m.ramp > 0 ? 1 : 0;
    const way = Math.hypot(at.vx, at.vy), cruise = (line?.knots || 8) * KNOT;
    m.order = m.throttle = m.shaft = lying ? 0 : Math.min(1, way / cruise);
    m.passengers = 6 + (Math.floor(at.trip ?? 0) % 7);
    m.lastPort = at.alongside || m.lastPort;
  }
  return s;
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
