'use strict';
// Every boat has one card, and the card holds only what the files read from it.
const test = require('node:test'), assert = require('node:assert/strict');
const sim = require('../assets/simulation/node').createSimulation();
const scope = {};require('../assets/simulation/boat-cards')(scope);
const { CARDS } = scope.SailingBoatCards;
const KEYS = ['gear', 'anchor', 'line', 'fender', 'hove', 'mark', 'skin', 'course', 'near', 'hull', 'rig', 'draft', 'upright', 'startSheet', 'kick', 'shake', 'nod', 'camera', 'guests'];

test('every boat has a card with her gear, and every card is a boat', () => {
  const ids = sim.profiles.ALL.map(c => c.id);
  for (const id of ids) assert.ok(Array.isArray(CARDS[id]?.gear), `${id} has no card with gear`);
  for (const id of Object.keys(CARDS)) assert.ok(ids.includes(id), `the card ${id} is no boat`);
});

test('a card holds only what is read from it, and an anchor where she carries one', () => {
  for (const [id, card] of Object.entries(CARDS)) {
    for (const key of Object.keys(card)) assert.ok(KEYS.includes(key), `${id}: no file reads '${key}'`);
    if (card.gear.includes('anchor')) assert.ok(card.anchor?.maxDepth > 0, `${id} carries an anchor with no card for it`);
  }
});
