'use strict';
// Every boat in the game, from the register in boats.js, for tests that go
// through all of them. A new boat is in these lists by herself.
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), ALL = sim.profiles.ALL;
const ids = ALL.map(c => c.id);
// A displacement ship under engine: she needs way on before the rudder bites.
const isShip = id => { const c = ALL.find(b => b.id === id); return !!(c?.propulsion && !c.vee); };
// A board is steered with the rig, not a rudder.
const isBoard = id => !!ALL.find(b => b.id === id)?.sailboard;

// Under engine: her own key (ignition), or a sailing boat with an inboard.
const engines = ALL.filter(c => c.ignition || sim.gear.ENGINE[c.id]).map(c => c.id);
// A sailing boat's inboard, run from the gear rather than the motor lever.
const isAux = id => !!sim.gear.ENGINE[id];
// A gear to go into and out of: every engine but a water jet.
const gearboxes = engines.filter(id => !(sim.gear.ENGINE[id] || ALL.find(c => c.id === id).propulsion).jet);

module.exports = { ALL, ids, engines, gearboxes, isAux, isShip, isBoard };
