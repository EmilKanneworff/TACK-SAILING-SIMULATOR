// The cruiser in a harbour: wheel hard over, short bursts and the bow thruster.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const D = Math.PI / 180;
const env = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
function manoeuvre(seconds, order, until) {
  const sim = createSimulation(), s = sim.createBoat('yacht', { x: 0, y: -3500, theta: 0, vx: 0, vy: 0 }, env), dt = sim.fixedDt;
  const step = o => sim.stepBoat(s, { steer: o.steer, steerDigital: false, difficulty: 'easy', gear: { engine: o.engine, bow: o.bow } }, env, dt);
  for (let t = 0; t < 3; t += dt) step({ steer: 0, engine: 0, bow: 0 });
  const x = s.x, y = s.y;
  let turned = 0, last = s.theta, path = 0, px = x, py = y, seen = 0, rudder = 0, t = 0;
  for (; t < seconds; t += dt) {
    step(order);
    turned += Math.atan2(Math.sin(s.theta - last), Math.cos(s.theta - last)); last = s.theta;
    path += Math.hypot(s.x - px, s.y - py); px = s.x; py = s.y;
    rudder = Math.max(rudder, Math.abs(s.rudder)); seen = Math.abs(turned);
    if (until && seen >= until * D) break;
  }
  return { t, radius: path / seen, turned: turned / D, ahead: s.x - x, aside: s.y - y, rudder: rudder / D };
}

test('under engine the cruiser\'s wheel goes to 40 degrees at harbour speed, and 35 without', () => {
  assert.ok(manoeuvre(4, { steer: 1, engine: 0, bow: 0 }).rudder > 39.5);
  const sim = createSimulation(), s = sim.createBoat('yacht', { theta: 0, vx: 0, vy: 0 }, env);
  for (let i = 0; i < 300; i++) sim.physics.updateHelm(s, { steer: 1, steerDigital: false }, env, sim.fixedDt);
  assert.ok(Math.abs(s.rudder / D - 35) < .5, `no engine: ${s.rudder / D}`);
});

// Before, at 30 and 60 % power: 17.2 s and 6.4 m, 12.5 s and 7.2 m for a quarter turn.
test('a burst with the wheel hard over turns the cruiser in little more than her own length', () => {
  for (const [engine, seconds, radius] of [[.3, 14, 3], [.6, 12, 5]]) {
    const r = manoeuvre(30, { steer: 1, engine, bow: 0 }, 90);
    assert.ok(r.t < seconds && r.radius < radius, `${engine}: ${r.t.toFixed(1)} s, radius ${r.radius.toFixed(1)} m`);
  }
  const thruster = manoeuvre(30, { steer: 1, engine: .3, bow: 1 }, 90);
  assert.ok(thruster.t < 10 && thruster.radius < 2, `${thruster.t.toFixed(1)} s, radius ${thruster.radius.toFixed(1)} m`);
});

test('wheel one way and bow thruster the other moves the cruiser sideways, nearly without turning', () => {
  const r = manoeuvre(15, { steer: 1, engine: .2, bow: -1 });
  // Metres to the side against metres of sideways swing of the bow and stern.
  assert.ok(Math.abs(r.aside) > 6 && Math.abs(r.aside) > 2.5 * Math.abs(r.ahead), `aside ${r.aside.toFixed(1)}, ahead ${r.ahead.toFixed(1)}`);
  assert.ok(Math.abs(r.turned) < 20, `turned ${r.turned.toFixed(0)} degrees`);
});
