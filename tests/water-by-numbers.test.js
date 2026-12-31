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

test('ballast, stern trim and a surf gate shape the stern wave only of a boat that has them', () => {
  const { surf } = scope.SailingBoatCards;
  for (const boat of boats) assert.equal(surf(boat, {}), null, boat.id);
  const boat = { mass: 3000 }, empty = surf(boat, { sternTrim: .5 }), full = surf(boat, { wakeBallast: 1000, sternTrim: .5, surfSide: -1 });
  assert.ok(full.rise > empty.rise && empty.rise > 1);
  assert.ok(full.steep > empty.steep && empty.steep > 1);
  assert.equal(full.side, -1);
  assert.equal(surf({ ...boat, surfSide: 1 }, { surfSide: 0 }), null);
});

// A stand-in for a loaded tow boat until she is on main: 7.0 x 2.6 m, 2385 kg
// and 1700 kg of water aboard.
test('a ballasted tow boat pulls a surf wave of over a metre, at the right speeds only', () => {
  const tow = { mass: 2385 + 1700, beam: 2.6, length: 7, hullSections: [[-3.25, 1.2]] };
  const saved = { physics: globalThis.SailPhysics, cards: globalThis.SailingBoatCards };
  globalThis.SailPhysics = { configFor: () => tow };
  globalThis.SailingBoatCards = scope.SailingBoatCards;
  require('../assets/simulation/wakes.js')(globalThis);
  require('../assets/hull-water.js');
  const { of, shape } = globalThis.SailingHullWater.surf;
  const at = (way, more = {}) => of({ main: { x: 0, y: 0, theta: 0, vx: way, vy: 0, wakeBallast: 1700, sternTrim: 1, surfSide: 1, ...more } });
  // The highest point of the water on each side and straight astern of the transom.
  const top = list => {
    const out = { port: 0, starboard: 0 };
    for (const wave of list) for (let d = 0; d < 20; d += .1) for (let lat = -9; lat < 9; lat += .1) {
      const x = -3.25 - d, h = shape(wave, 0, x, lat), side = lat > 0 ? 'starboard' : 'port';
      out[side] = Math.max(out[side], h);
    }
    return out;
  };
  const surf = top(at(5.4));
  assert.ok(surf.starboard > 1 && surf.starboard < 1.5, 'surf side ' + surf.starboard);
  assert.ok(surf.port < .45 * surf.starboard, 'washed side ' + surf.port);
  const towed = top(at(9.5, { surfSide: 0 }));
  assert.ok(towed.port > .8 && towed.starboard > .8, 'towing ' + towed.port);
  assert.equal(at(1.5).length, 0);
  assert.equal(at(17).length, 0);
  // Each works by itself (owner, 31 Dec): with empty tanks the gate and the
  // wedge still shape a small wave, well under half the ballasted one.
  const empty = top(at(5.4, { wakeBallast: 0 }));
  assert.ok(empty.starboard > .25 && empty.starboard < .5 * surf.starboard, 'empty tanks ' + empty.starboard);
  assert.equal(at(5.4, { wakeBallast: undefined, sternTrim: undefined, surfSide: undefined }).length, 0);
  Object.assign(globalThis, { SailPhysics: saved.physics, SailingBoatCards: saved.cards });
});
