'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const scope = { TackCraftKit: { clamp, mix, smooth } };
require('../assets/simulation/boat-cards')(scope);
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/fast-water.js'), 'utf8'), scope);

const tail = (id, { trim = 0, rpm = 4800, under = 1, V = 20 } = {}) => new scope.TackFastWater({ model: sim.profiles.get(id) })
  .tail({ motor: { trim: trim * Math.PI / 180, engines: [{ rpm, under, gear: 1 }] } }, V, 0);

test('trimmed up, the propeller throws a high tail; trimmed in, it stays flat and low', () => {
  for (const id of ['rib', 'speedboat']) {
    const t = sim.profiles.get(id).propulsion.trim, low = tail(id, { trim: t.in }), high = tail(id, { trim: t.out });
    assert.ok(low.vh < 1.6, id + ' flat ' + low.vh);
    assert.ok(high.vh > 6, id + ' high ' + high.vh);
    assert.ok(high.strength > 3 * low.strength, id + ' ' + low.strength + ' ' + high.strength);
  }
});

test('no tail from a propeller out of the water, at low speed, or on shafts', () => {
  assert.equal(tail('rib', { trim: 14, under: 0 }).strength, 0);
  assert.equal(tail('rib', { trim: 14, V: 4 }).strength, 0);
  assert.equal(tail('mahogni', { trim: 10 }), null);
});
