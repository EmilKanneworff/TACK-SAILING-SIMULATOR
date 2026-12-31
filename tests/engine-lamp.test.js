// The one indication of the motor: what it says for each kind of craft.
const test = require('node:test'), assert = require('node:assert');
require('../assets/engine-lamp.js');
const L = globalThis.TackEngineLamp;
const sail = (engine, key, has = true, oars = false) => ({ command: { engine }, s: { gear: { engine: { key } } }, gear: new Set(has ? ['engine'] : []), model: { oars } });

test('a boat with a key is off, starting or running', () => {
  const c = { s: { motor: { key: 1 } } };
  assert.equal(L.ofBoat(c, { order: { off: true } }), 'off');
  assert.equal(L.ofBoat(c, { order: {} }), 'starting');
  assert.equal(L.ofBoat({ s: { motor: {} } }, { order: {} }), 'on');
});
test('a boat with sails says what her engine does, and nothing without one', () => {
  assert.equal(L.ofBoat(sail(null)), 'off');
  assert.equal(L.ofBoat(sail(0, 1)), 'starting');
  assert.equal(L.ofBoat(sail(0)), 'on');
  assert.equal(L.ofBoat(sail(null, 0, false)), null);
  assert.equal(L.ofBoat(sail(null, 0, true, true)), null);
});
test('craft that fly and the pickup', () => {
  assert.equal(L.ofCraft({ engineOn: false, engineStart: 0 }), 'off');
  assert.equal(L.ofCraft({ engineOn: true, engineStart: .4 }), 'starting');
  assert.equal(L.ofCraft({ engineOn: true, engineStart: 1 }), 'on');
  assert.equal(L.ofCraft({}), null);
  assert.equal(L.ofCar({ stalled: true }), 'off');
  assert.equal(L.ofCar({ stalled: false }), 'on');
});
test('a dial gets the state in words, and is left alone without a motor', () => {
  const item = { read: () => ({ text: 'x' }) };
  assert.deepEqual(L.dress(item, () => null).read(), { text: 'x' });
  assert.equal(L.dress(item, () => 'starting').read().figure, 'Starter');
  assert.equal(L.dress(item, () => 'starting').read().busy, true);
});
