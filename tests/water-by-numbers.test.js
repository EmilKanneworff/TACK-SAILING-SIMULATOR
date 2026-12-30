'use strict';

// Water lives in shared code (owner, 30 Dec): a boat only has her numbers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();
const scope = {};
require('../assets/simulation/boat-cards')(scope);
const { CARDS, water, sizeClass } = scope.SailingBoatCards;

const boats = sim.profiles.ALL;
const WATER_FILES = ['hull-water', 'fast-water', 'fine-water', 'foam-map', 'slow-wake', 'v-wake', 'spray-sheet', 'crest-spray', 'breaking-foam',
  'simulation/boat-water', 'simulation/prop-wash'];

test('no water code asks which boat she is', () => {
  const ids = Object.keys(sim.profiles.CONFIGS).join('|');
  const asked = new RegExp(`(\\b(id|boatId|family)\\s*[!=]==?\\s*['"])|(['"](${ids})['"]\\s*[!=]==?\\s*[\\w.?]*\\b(id|boatId)\\b)|(^\\s*['"]?(${ids})['"]?\\s*:\\s*\\{)`);
  // 'low' and 'balanced' are picture quality, not boats.
  const quality = /graphicsProfile\??\.id\s*[!=]==?\s*'(low|balanced)'/g;
  const found = WATER_FILES.flatMap(name => fs.readFileSync(path.join(__dirname, '../assets', name + '.js'), 'utf8')
    .split('\n').map((line, i) => ({ line: line.replace(quality, ''), at: `${name}.js:${i + 1}` })).filter(row => asked.test(row.line)).map(row => row.at));
  assert.deepEqual(found, []);
});

test('every card gives a hull draught, and no card holds wake numbers', () => {
  for (const [id, card] of Object.entries(CARDS)) {
    assert.ok(card.draft > 0 && card.draft <= sim.profiles.CONFIGS[id].hullDepth, id + ' draught');
    assert.equal(card.wake, undefined, id + ' has its own wake numbers');
  }
  for (const boat of boats) assert.ok(CARDS[boat.id]?.draft, boat.id + ' has no card with a draught');
});

test('the water of any boat comes from her numbers', () => {
  for (const boat of boats) for (const [key, value] of Object.entries(water(boat))) assert.ok(value > 0 && Number.isFinite(value), `${boat.id} ${key}`);
  // A boat nobody has heard of gets the same water as her twin.
  const laser = sim.profiles.get('laser');
  assert.deepEqual(water({ ...laser, id: 'new', draft: CARDS.laser.draft }), water({ ...laser, draft: CARDS.laser.draft }));
});

test('the cells of the water follow her size', () => {
  const sizes = Object.fromEntries(boats.map(boat => [boat.id, sizeClass(boat)]));
  assert.equal(sizes.faaborg3, 2);
  assert.equal(sizes.ferry, 1);
  assert.deepEqual(Object.keys(sizes).filter(id => sizes[id]).sort(), ['faaborg3', 'ferry']);
});
