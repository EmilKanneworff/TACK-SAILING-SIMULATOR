'use strict';
// The painted aircraft instruments: every kind draws with only finite numbers,
// at rest, at the limits and with readings missing.
const test = require('node:test'), assert = require('node:assert/strict');
require('../assets/gauge-faces.js');
const F = globalThis.TackGaugeFaces;

function recorder() {
  const bad = [], grad = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(_, k) {
      if (k === 'bad') return bad;
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      return (...a) => { for (const x of a) if (typeof x === 'number' && !Number.isFinite(x)) bad.push(k); };
    },
    set() { return true; }
  });
  return ctx;
}

test('every instrument draws with finite numbers, whatever it reads', () => {
  const cases = [{}, { knots: 0, pitch: 0, roll: 0, feet: 0, rate: 0, slip: 0, deg: 0, fpm: 0, rpm: 0, seconds: 0 },
    { knots: 400, pitch: 2, roll: -4, feet: -2000, rate: 30, slip: 5, deg: 725, fpm: -9000, rpm: 9000, seconds: 1e6, fuelL: 50, fuelR: -1, oilT: 500, oilP: 300 }];
  assert.ok(F.KINDS.length >= 9);
  for (const kind of F.KINDS) for (const v of cases) {
    const ctx = recorder();
    assert.equal(F.draw(ctx, kind, 100, 100, 80, v), true, kind);
    assert.deepEqual(ctx.bad, [], `${kind} ${JSON.stringify(v)}`);
  }
  assert.equal(F.draw(recorder(), 'no-such', 0, 0, 1, {}), false);
});
