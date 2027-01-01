'use strict';
// Scaling change 2 (owner, 30 Dec): a boat's camera, engine shake and guest
// seats can come from her card, so a new boat touches one file for them. The
// sport fisher's were moved there unchanged.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
// The cards and the guests as the browser installs them, one after the other.
const scope = {};
require('../assets/simulation/boat-cards.js')(scope);
require('../assets/simulation/guests.js')(scope);
const Cards = scope.SailingBoatCards;
globalThis.SailingBoatCards = Cards;
require('../assets/engine-shake.js');
require('../assets/craft-camera.js');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the sport fisher keeps the very numbers she had before the move', () => {
  const G = scope.TackGuests;
  assert.deepEqual(globalThis.TackShake.LOOK.sportsfisker, { shift: .0030, roll: .0011, kick: .006, order: .75, idle: 600, fast: 1600 });
  assert.equal(globalThis.TackShake.NOD.sportsfisker, .004);
  assert.equal(globalThis.TackCraftCamera.dip({ boatId: 'sportsfisker' }), .07);
  assert.deepEqual(JSON.parse(JSON.stringify(G.BOATS.sportsfisker)), {
    max: 3,
    seats: [{ x: .20, y: 3.74, z: -.35, face: 0, floor: 3.19 }, { x: -5.85, y: 1.27, z: 0, face: 2, floor: .55 }, { x: -.55, y: 3.72, z: 1.45, face: -1, floor: 3.19 }],
    dog: { x: -4.6, y: .57, z: .9, face: 0, floor: .57 }
  });
});

test('the three files read the cards and no longer hold the sport fisher', () => {
  for (const [file, key] of [['assets/engine-shake.js', "table('shake')"], ['assets/engine-shake.js', "table('nod')"], ['assets/craft-camera.js', "table('camera')"], ['assets/simulation/guests.js', "table('guests')"]]) {
    const text = read(file);
    assert.ok(text.includes(key), `${file} reads ${key}`);
    assert.ok(!/sportsfisker\s*:/.test(text), `${file} has no line of her own for the sport fisher`);
  }
});
