'use strict';
// The Skiff 49's mainsail and jib are nets of cloth.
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
const hold = (s, env, twa, seconds, watch, control = {}) => {
  const theta = (90 - twa) * D;
  for (let i = 0; i < seconds * 60; i++) {
    sim.stepBoat(s, { steer: P.clamp(-3.2 * P.wrap(theta - s.theta) + 1.3 * s.omega, -1, 1), trim: 0, crewPose: 3, difficulty: 'easy', ...control }, env, dt);
    watch?.(s, i * dt, K.of(s));
  }
  return s;
};
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;

test('her two nets give the drive, and they are all that pulls on her', () => {
  const env = field(5), s = launch(env, 60, .75), drive = [];
  hold(s, env, 60, 14, (state, t, net) => {
    if (t < 8) return;
    const { main, jib } = state.sail;
    assert.ok(Math.abs(main.drive + jib.drive - state.sail.drive) < 1e-6);
    assert.ok(Math.abs(Math.hypot(main.drive, main.sideForce, main.vertical) - Math.hypot(...net.load.slice(0, 3))) < 1e-3);
    drive.push(state.sail.drive);
  });
  assert.ok(K.of(s).jib && mean(drive) > 150, `drive ${mean(drive)} N`);
  assert.ok(Math.abs(s.sail.main.area - c.mainArea) < .01 && Math.abs(s.sail.jib.area - c.jibArea) < .01);
});

test('with the sheets let go they stream and the drive is gone', () => {
  const env = field(7), s = launch(env, 75, .7), drive = [], loose = [], leech = [];
  hold(s, env, 75, 10, (state, t) => { if (t > 7) drive.push(state.sail.drive); });
  hold(s, env, 75, 6, (state, t, { jib }) => { if (t > 2.5) { loose.push(state.sail.drive); leech.push(jib.z[3 * K.WIDE + K.COLS]); } }, { sheetTarget: 0, trimFast: true });
  assert.ok(mean(drive) > 250, `drive before ${mean(drive)}`);
  assert.ok(mean(loose) < .25 * mean(drive), `drive after ${mean(loose)} of ${mean(drive)}`);
  assert.ok(Math.max(...leech) - Math.min(...leech) > .15, `the leech sweeps ${Math.max(...leech) - Math.min(...leech)} m`);
});

// The mast is the line the luff rides on, and the boom runs from it to the clew.
// Low cloth away from the luff must not stand on the wrong side of either.
test('the cloth does not go through the mast or the boom, close-hauled, off the wind and through a tack', () => {
  for (const wind of [4, 8]) {
    const env = field(wind), s = launch(env, 45, .8), bad = [];
    const look = (state, t, net) => {
      const low = K.WIDE, boomZ = x => net.z[K.CLEW] * (net.cut.x - x) / (net.cut.x - net.x[K.CLEW]);
      // The first row lies just above the boom: it may belly, but not cross far under to the other side.
      for (let i = 2; i < K.COLS; i++) {
        const n = low + i, side = Math.sign(net.z[K.CLEW]);
        if (Math.abs(net.boom) > 8 * D && side * (net.z[n] - boomZ(net.x[n])) < -.25) bad.push(`boom ${wind} m/s ${t.toFixed(1)} s`);
      }
      // No node of the mainsail stands forward of its mast, save for what the bend of the mast carries.
      for (let n = 0; n < K.HEAD; n++) if (n % K.WIDE && net.x[n] > net.cut.x + .05) bad.push(`mast ${wind} m/s ${t.toFixed(1)} s`);
    };
    hold(s, env, 45, 8, (state, t, net) => { if (t > 4) look(state, t, net); });
    hold(s, env, 110, 8, (state, t, net) => { if (t > 4) look(state, t, net); }, { sheetTarget: P.sheetFromTrim(.3, 'skiff') });
    hold(s, env, 45, 8, (state, t, net) => { if (t > 4) look(state, t, net); }, { sheetTarget: P.sheetFromTrim(.8, 'skiff') });
    hold(s, env, -45, 12, (state, t, net) => { if (t > 8) look(state, t, net); });
    assert.ok(!s.capsized && s.wind.twa > 0, `${wind} m/s: through the wind`);
    assert.deepEqual(bad.slice(0, 5), []);
  }
});

test('the nets stay whole when she goes over and comes up again', () => {
  const env = field(8), s = launch(env, 70, .6);
  hold(s, env, 70, 4);
  s.heel = 92 * D;
  let clock = 0;
  for (let i = 0; i < 14 * 60; i++) {
    sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 3, difficulty: 'easy' }, env, dt);
    clock += dt * 1000; sim.recovery.update(s, env, clock);
    const net = K.of(s);
    for (const t of [net, net.jib]) for (let n = 0; n < K.NODES; n += 5) assert.ok(Math.hypot(t.x[n] - t.cut.x, t.y[n] - t.cut.y, t.z[n]) < 12);
  }
  assert.ok(!s.capsized && Number.isFinite(s.sail.drive));
});
