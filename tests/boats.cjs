'use strict';
// Every boat in the game, from the register in boats.js, for tests that go
// through all of them. A new boat is in these lists by herself.
const { createSimulation } = require('../assets/simulation/node');

const ALL = createSimulation().profiles.ALL;
const ids = ALL.map(c => c.id);
// A displacement ship under engine: she needs way on before the rudder bites.
const isShip = id => { const c = ALL.find(b => b.id === id); return !!(c?.propulsion && !c.vee); };
// A board is steered with the rig, not a rudder.
const isBoard = id => !!ALL.find(b => b.id === id)?.sailboard;

module.exports = { ALL, ids, isShip, isBoard };
