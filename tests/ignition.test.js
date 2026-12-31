'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();
require('../assets/simulation/ignition')(globalThis);
require('../assets/engine-shake');
require('../assets/engine-start-audio');
const I = globalThis.TackIgnition;
const { engines, isAux } = require('./boats.cjs');

const dt = sim.fixedDt;
const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const run = (s, seconds, control) => { for (let i = 0; i < Math.round(seconds / dt); i++) sim.stepBoat(s, control, calm, dt); };
const revs = s => (s.motor?.engines || s.motor?.diesels || [s.gear?.engine || { rpm: 0 }]).map(e => e.rpm);

for (const id of engines) {
  test(`${id}: the key stops her dead, no gas moves her, and it starts her again`, () => {
    const aux = isAux(id), order = (off, throttle = 0) => aux ? { gear: off ? {} : { engine: throttle } } : { motor: { off, throttle } };
    const s = sim.createBoat(id, { x: 0, y: -13000, theta: 0, vx: 0, vy: 0 }, calm);
    run(s, 6, order(false));
    assert.ok(revs(s).every(r => r > 400), 'runs');
    run(s, 6, order(true, 1));
    assert.ok(revs(s).every(r => r === 0), 'stopped');
    if (aux) assert.equal(s.gear.engine, undefined); else assert.ok(s.motor.thrust < 1, 'at most the drag of a still propeller');
    // Sportsfisker's two big diesels push on as they run down: 23 t keeps .37 m/s of way.
    assert.ok(Math.hypot(s.vx, s.vy) < (id === 'sportsfisker' ? .4 : .3), `${id} ${Math.hypot(s.vx, s.vy)}`);
    run(s, .3, order(false));
    assert.ok(revs(s)[0] < 450, 'the starter is turning, she has not caught');
    run(s, 8, order(false));
    assert.ok(revs(s).every(r => r > 400));
    assert.equal(aux ? s.gear.engine.key : s.motor.key, undefined, 'the start is over');
  });
}

test('a control without the key leaves a stopped engine stopped', () => {
  const s = sim.createBoat('rib', { x: 0, y: -13000 }, calm);
  run(s, 3, { motor: { off: true } });
  run(s, 1, { motor: { throttle: 1 } });
  assert.deepEqual(revs(s), [0, 0]);
});

test('shaking, smoke and sound come from the same moments', () => {
  const rate = 8000, loud = (a, t) => Math.max(...a.slice(Math.round(t * rate), Math.round((t + .05) * rate)).map(Math.abs));
  for (const [kind, k] of Object.entries(I.KINDS)) {
    const start = globalThis.TackStartAudio.render(kind, false, 1, rate), stop = globalThis.TackStartAudio.render(kind, true, 1, rate);
    const starter = loud(start, k.crank * .25);
    assert.ok(loud(start, k.crank) > 1.5 * starter, `${kind}: the catch is heard over the starter`);
    const shook = (off, t) => Math.max(...[...Array(20)].map((_, i) => Math.abs(I.jerk(kind, { off, t: t + i / 200 }, 0))));
    assert.ok(shook(false, k.crank) > 1.5 * shook(false, k.crank * .25), `${kind}: and felt`);
    assert.ok(I.smoke(kind, { off: false, t: k.crank + .1 }, 0) > .5 && I.smoke(kind, { off: false, t: k.fires[0] - .2 }, 0) === 0);
    assert.ok(loud(stop, k.cough) > .1 && shook(true, k.cough) > .2, `${kind}: the last cough`);
    assert.ok(loud(stop, k.stop + .5) < .02 && shook(true, k.stop + .65) === 0, `${kind}: then still and silent`);
    assert.equal(I.revs(kind, { off: true, t: k.stop + .1, from: [700] }, 0, 700), 0);
  }
});
