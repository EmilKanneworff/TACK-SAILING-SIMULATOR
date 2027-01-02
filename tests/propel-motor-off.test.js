'use strict';

// A propeller, jet or rotor throws water only while its engine runs. Every boat
// with an engine, new ones too, and both flying craft, with the engine off:
// lying still, with the lever pushed forward, drifting astern, coasting and
// stopped at speed. Spray from the hull and the waves at speed is another matter.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { engines, isAux } = require('./boats.cjs');
const sim = require('../assets/simulation/node').createSimulation();

const dt = sim.fixedDt;
const env = { speed: 6, direction: 1, gusts: 0, waveHeight: .5, chop: .3, shelter: false, difficulty: 'easy' };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const scope = { TackCraftKit: { clamp, mix, smooth }, SailingPropWash: sim.propWash };
require('../assets/simulation/boat-cards')(scope);
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/fast-water.js'), 'utf8'), scope);

// Everything that draws or drives water from her machinery.
function water(id, s) {
  const c = sim.profiles.get(id), out = [];
  if (sim.propWash.streams(s, c).length) out.push('stream');
  if (s.motor?.churn > .01) out.push(`churn ${s.motor.churn.toFixed(2)}`);
  if (c.kind === 'motor' && c.propulsion.positions && !c.sailboard) {
    const fast = new scope.TackFastWater({ model: c });
    if (fast.streams(s).some(q => q.power || q.wash || q.load)) out.push('blades');
    if (fast.churn(s) > 0) out.push('wake churn');
    if (s.motor.engines?.some((e, i) => fast.tail(s, 20, i)?.strength)) out.push('tail');
  }
  return out;
}

const scenarios = [
  ['lying still', 0, [[6, true, 0]]],
  ['lever forward', 0, [[6, true, 1]]],
  ['drifting astern', -4, [[6, true, 1]]],
  ['coasting', 10, [[6, true, 1]]],
  ['stopped at speed', 0, [[8, false, 1], [6, true, 1]]]
];

for (const id of engines) {
  test(`${id}: no water from the propeller with the engine off`, () => {
    const aux = isAux(id), control = (off, t) => aux ? { gear: off ? {} : { engine: t } } : { motor: { off, throttle: t } };
    for (const [name, vx, parts] of scenarios) {
      const s = sim.createBoat(id, { x: 0, y: -13000, theta: 0, vx, vy: 0 }, env);
      parts.forEach(([seconds, off, throttle], k) => {
        const seen = new Set();
        for (let i = 0; i < Math.round(seconds / dt); i++) {
          sim.stepBoat(s, control(off, throttle), env, dt);
          // The boat keeps a sailing boat's engine until it has come to rest.
          if (off && (i * dt > 4 || !parts.slice(0, k).length)) for (const w of water(id, s)) seen.add(w);
        }
        assert.deepEqual([...seen], [], `${id}, ${name}`);
      });
    }
  });

  test(`${id}: and the water comes with the engine`, () => {
    const s = sim.createBoat(id, { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, env);
    for (let i = 0; i < Math.round(10 / dt); i++) sim.stepBoat(s, isAux(id) ? { gear: { engine: 1 } } : { motor: { off: false, throttle: .5 } }, env, dt);
    assert.ok(sim.propWash.streams(s, sim.profiles.get(id)).length, id);
  });
}

// The craft that fly.
const air = {};
require('../assets/simulation/air.js')(air);
require('../assets/simulation/air-seaplane.js')(air);
require('../assets/simulation/air-helicopter.js')(air);
require('../assets/simulation/rotor-wash.js')(air);
const sea = air.TackAir.world({ water: () => 0 });

test('Terne: no blast on the water with the engine off, blades turning or not', () => {
  const P = air.TackSeaplane, s = P.create(sea, { x: 0, y: 0, theta: 0 });
  s.engineOn = true; s.engineStart = 1; s.rpm = 2500;
  P.step(s, { throttle: 1 }, sea, dt, {});
  assert.ok(s.propSpray > 0, 'running, she blows');
  P.step(s, { engine: 'stop' }, sea, dt, {});
  assert.ok(s.rpm > 1500, 'the blades still turn');
  assert.equal(s.propSpray, 0);
});

test('Libel: no rotor wash with the engine off, the rotor turning or not', () => {
  const H = air.TackHelicopter, R = air.TackRotorWash;
  Object.assign(air, { addEventListener() {}, TackAirCraft: { libel: { physics: H } } });
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/air-mode.js'), 'utf8'), air);
  const mode = air.TackAirMode.mode, s = H.create(sea, { x: 0, y: 0, z: 3, theta: 0, flying: true });
  Object.assign(mode, { id: 'libel', s, world: Object.assign(sea, { now: {} }), difficulty: 'easy' });
  const state = { time: 0 };
  air.TackAirMode.fixed(state, {}, dt, {});
  assert.equal(R.sources.size, 1, 'running, she blows');
  mode.pending = { engine: 'stop' };
  air.TackAirMode.fixed(state, {}, dt, {});
  assert.ok(s.rotorSpeed > 10, 'the rotor still turns');
  assert.equal(R.sources.size, 0);
});
