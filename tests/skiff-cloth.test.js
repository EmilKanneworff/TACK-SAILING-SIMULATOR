'use strict';
// The Skiff 49 is drawn as cloth: nets that are moved by the boat's state and give
// nothing back. The physics sails her by the table.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), P = sim.physics, K = sim.cloth, D = P.DEG, dt = 1 / 60;
const c = P.configFor('skiff');
const field = speed => ({ ...P.DEFAULT_ENV, boatId: 'skiff', difficulty: 'easy', windReferenceHeight: 2, speed, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, helmHold: true });
const launch = (env, twa, trim) => {
  const theta = (90 - twa) * D;
  return sim.createBoat('skiff', { x: 0, y: -13000, theta, vx: 3 * Math.cos(theta), vy: 3 * Math.sin(theta), sheet: P.sheetFromTrim(trim, 'skiff'), crewPose: 2 }, env);
};
// Sail her, and draw her once a step as a screen does.
const sailDrawn = (s, env, twa, seconds, net, watch, control = {}) => {
  const theta = (90 - twa) * D;
  for (let i = 0; i < seconds * 60; i++) {
    sim.stepBoat(s, { steer: P.clamp(-3.2 * P.wrap(theta - s.theta) + 1.3 * s.omega, -1, 1), trim: 0, crewPose: 3, difficulty: 'easy', ...control }, env, dt);
    net = K.sketch(net, s, env, dt);
    watch?.(net, i * dt);
  }
  return net;
};
const whole = net => [net, net.jib].every(t => Array.from({ length: K.NODES }, (_, n) => Math.hypot(t.x[n] - t.cut.x, t.y[n] - t.cut.y, t.z[n])).every(d => d < 12));

test('drawing the cloth changes nothing in how she sails', () => {
  assert.ok(c.drawnCloth && !c.cloth);
  const env = field(7), a = launch(env, 60, .7), b = launch(env, 60, .7);
  sailDrawn(a, env, 60, 5);
  for (let i = 0; i < 300; i++) sim.stepBoat(b, { steer: P.clamp(-3.2 * P.wrap(30 * D - b.theta) + 1.3 * b.omega, -1, 1), trim: 0, crewPose: 3, difficulty: 'easy' }, env, dt);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.equal(K.of(a), undefined);
});

test('the nets move once in two pictures, and follow the boom and the sheet', () => {
  const env = field(7), s = launch(env, 60, .75);
  let net = sailDrawn(s, env, 60, 3);
  const before = net.stamp;
  net = sailDrawn(s, env, 60, 1, net);
  assert.ok(net.stamp - before >= 29 && net.stamp - before <= 31, `${net.stamp - before} steps in a second`);
  assert.ok(Math.abs(P.wrap(net.boom - s.boom)) < 3 * D, `boom ${net.boom / D} for ${s.boom / D}`);
});

test('on a run the boom is drawn level with the gooseneck', () => {
  const env = field(7), s = launch(env, 150, .15), net = sailDrawn(s, env, 150, 8);
  assert.ok(Math.abs(net.boom) > 40 * D);
  assert.ok(Math.abs(net.y[K.CLEW] - net.cut.y) < .08, `clew ${net.y[K.CLEW] - net.cut.y} m from the gooseneck`);
});

test('with the sheet let go the leech streams', () => {
  const env = field(7), s = launch(env, 75, .7), leech = [];
  const net = sailDrawn(s, env, 75, 5);
  sailDrawn(s, env, 75, 6, net, (t, time) => { if (time > 2.5) leech.push(t.jib.z[3 * K.WIDE + K.COLS]); }, { sheetTarget: 0, trimFast: true });
  assert.ok(Math.max(...leech) - Math.min(...leech) > .15, `the leech sweeps ${Math.max(...leech) - Math.min(...leech)} m`);
});

// The mast is the line the luff rides on, and the boom runs from it to the clew.
test('the mainsail does not go through the mast or the boom, close-hauled, off the wind and through a tack', () => {
  for (const wind of [4, 8]) {
    const env = field(wind), s = launch(env, 45, .8), bad = [];
    const look = (net, t) => {
      const boomZ = x => net.z[K.CLEW] * (net.cut.x - x) / (net.cut.x - net.x[K.CLEW]), side = Math.sign(net.z[K.CLEW]);
      for (let i = 2; i < K.COLS; i++) {
        const n = K.WIDE + i;
        if (Math.abs(net.boom) > 8 * D && side * (net.z[n] - boomZ(net.x[n])) < -.25) bad.push(`boom ${wind} m/s ${t.toFixed(1)} s`);
      }
      for (let n = 0; n < K.HEAD; n++) if (n % K.WIDE && net.x[n] > net.cut.x + .05) bad.push(`mast ${wind} m/s ${t.toFixed(1)} s`);
    };
    const late = from => (net, t) => { if (t > from) look(net, t); };
    let net = sailDrawn(s, env, 45, 8, undefined, late(4));
    net = sailDrawn(s, env, 110, 8, net, late(4), { sheetTarget: P.sheetFromTrim(.3, 'skiff') });
    net = sailDrawn(s, env, 45, 8, net, late(4), { sheetTarget: P.sheetFromTrim(.8, 'skiff') });
    sailDrawn(s, env, -45, 12, net, late(8));
    // In 8 m/s the helm of this test leaves her in irons, which tries the cloth too.
    if (wind === 4) assert.ok(!s.capsized && s.wind.twa > 0, 'through the wind');
    assert.deepEqual(bad.slice(0, 5), []);
  }
});

test('the nets stay whole when she goes over and comes up again', () => {
  const env = field(8), s = launch(env, 70, .6);
  let net = sailDrawn(s, env, 70, 4);
  s.heel = 92 * D;
  let clock = 0;
  for (let i = 0; i < 14 * 60; i++) {
    sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 3, difficulty: 'easy' }, env, dt);
    clock += dt * 1000; sim.recovery.update(s, env, clock);
    net = K.sketch(net, s, env, dt);
    assert.ok(whole(net));
  }
  assert.ok(!s.capsized);
});
