'use strict';
// A dinghy is tacked by rolling her: the sailor hikes on the old side as she
// comes up into the wind, she comes over on top, he crosses and presses her flat.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), P = sim.physics, D = P.DEG, laser = sim.profiles.get('laser');
const lim = P.clamp, sheetTarget = P.sheetFromTrim(.9, 'laser');

// Fourteen seconds close-hauled, then the helm goes over. `side` is the side the
// sailor starts on, and all angles are positive towards it.
function tack(wind, side, { difficulty = 'easy', crew, turnFor = Infinity, waveHeight = .06, seconds = 8 } = {}) {
  const env = { ...P.DEFAULT_ENV, boatId: 'laser', difficulty, speed: wind, direction: 92, gusts: .12, waveHeight, chop: .18, shelter: false, ironsHelp: false, autoRecovery: false };
  delete env.waves;
  const eye = P.wrap((90 - 92) * D), from = P.wrap(eye + side * 46 * D), to = P.wrap(eye - side * 46 * D);
  const s = sim.createBoat('laser', { x: 0, y: -9000, theta: from, vx: 1.7 * Math.cos(from), vy: 1.7 * Math.sin(from), sheet: sheetTarget, crewPose: 2, crew: side }, env);
  const run = { through: null, rolled: -Infinity, before: 0, after: 0, sideAtEye: null, slowest: Infinity, clear: Infinity, rolls: 0, s };
  for (let i = 0; i < (14 + seconds) * 60; i++) {
    const t = i / 60 - 14, turning = t >= 0 && t < turnFor, want = turning ? to : from;
    const orders = difficulty === 'easy' ? {} : t < 0 ? { crew: side, crewPose: Math.abs(s.heel / D) > 4 ? 2 : 1 } : crew(t, run);
    const before = s.crewAuto?.roll || 0;
    sim.stepBoat(s, { steer: lim(-(turning ? 6 : 3.2) * P.wrap(want - s.theta) + 1.25 * s.omega, -1, 1), steerDigital: false, trim: 0, sheetTarget, difficulty, ...orders }, env, 1 / 60);
    if (!before && s.crewAuto?.roll) run.rolls++;
    const heel = s.heel / D * side, twa = P.wrap(s.theta - eye) * side;
    // To leeward on the old tack is away from him; on the new one it is towards where he sat.
    if (t >= -3 && t < 0) run.before -= heel / 180;
    if (t >= seconds - 2) run.after += heel / 120;
    if (t < 0) continue;
    run.rolled = Math.max(run.rolled, heel); run.slowest = Math.min(run.slowest, Math.hypot(s.vx, s.vy));
    if (run.through === null && twa < 0) { run.through = t; run.sideAtEye = s.crewSideBlend * side; }
    // The boom passes over his head, not through it.
    const head = s.crewJoints.head, boom = (laser.mastX - head.x) * Math.tan(s.boom);
    if (Math.abs(head.z - boom) < .17) run.clear = Math.min(run.clear, laser.boomY - head.y - .12);
  }
  return run;
}

test('the automatic crew rolls the Laser through the wind in light and moderate air, and flattens her', () => {
  for (const wind of [2.9, 4.3]) for (const side of [-1, 1]) {
    const run = tack(wind, side), seen = JSON.stringify({ wind, side, ...run, s: undefined });
    assert.ok(run.through > 1 && run.through < 2.8, seen);
    assert.ok(run.sideAtEye > .9, 'he is still on the old side at the eye of the wind ' + seen);
    assert.ok(run.rolled > 16 && run.rolled < 32, 'she comes over on top ' + seen);
    assert.ok(Math.abs(run.after) < Math.abs(run.before) + 3, 'and is pressed as flat as she was before ' + seen);
    assert.ok(run.s.crewSideBlend * side < -.95, 'from the new side ' + seen);
    assert.ok(run.clear > .05, 'under the boom ' + seen);
  }
});

test('the roll saves way in a light wind', t => {
  const rolled = tack(2.9, 1), roll = laser.crewRoll;
  t.after(() => { laser.crewRoll = roll; });
  laser.crewRoll = 0;
  const flat = tack(2.9, 1);
  assert.ok(flat.rolled < 8, 'flat ' + flat.rolled);
  assert.ok(rolled.slowest > flat.slowest * 1.05, rolled.slowest + ' against ' + flat.slowest);
});

test('she is not rolled when it blows, on a beat in waves, or in a luff that comes to nothing', () => {
  for (const side of [-1, 1]) {
    assert.equal(tack(7, side, { waveHeight: .3 }).rolls, 0, 'fresh wind');
    assert.equal(tack(4.3, side, { turnFor: 0, waveHeight: .4, seconds: 40 }).rolls, 0, 'on a beat');
    const luff = tack(3.6, side, { turnFor: .7, seconds: 7 });
    assert.equal(luff.through, null); assert.ok(luff.rolled < 14 && !luff.s.capsized, 'luffed ' + luff.rolled);
    assert.ok(luff.s.crewSideBlend * side > .95, 'he keeps his side');
  }
});

test('on hard the roll is the player\'s own: hiking through the eye gives it, sitting in does not', () => {
  for (const side of [-1, 1]) {
    const across = run => run.through === null ? side : -side;
    const hiked = tack(2.9, side, { difficulty: 'hard', crew: (t, run) => ({ crew: across(run), crewPose: run.through === null ? 3 : t - run.through > .7 ? 2 : 1 }) });
    const sat = tack(2.9, side, { difficulty: 'hard', crew: (t, run) => ({ crew: across(run), crewPose: 1 }) });
    assert.ok(hiked.rolled > 18 && hiked.rolled < 45 && !hiked.s.capsized, 'hiked ' + hiked.rolled);
    assert.ok(sat.rolled < 12, 'sat in ' + sat.rolled);
    assert.ok(hiked.through < sat.through + .3, hiked.through + ' against ' + sat.through);
  }
});
