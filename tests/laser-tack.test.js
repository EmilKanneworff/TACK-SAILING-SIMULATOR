'use strict';
// Twelve tacks of an ILCA 7 with instruments, in 9.2 m/s of wind (Semb et al., Applied
// Sciences 2025, 15(15), 8629, table 2, https://www.mdpi.com/2076-3417/15/15/8629). Over the
// ten seconds about head to wind she held 2.09 m/s on the average (1.8-2.4), .87 of the 2.43
// she came in with (.77-.96), and had four fifths of that again 1.5-3.7 s after head to wind.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), P = sim.physics, D = P.DEG, dt = 1 / 60, WIND = 9.2, NORTH = 90 * D;

// As the class teaches it: the sheet home until she is head to wind, a little out in the
// turn, and home again. Eases when she lies over. `full` is how far in, `ease` how far out.
function tack({ from, full, ease, time, waves }) {
  const heading = twa => NORTH - from * twa * D, start = heading(43), target = heading(-45);
  const env = { ...P.DEFAULT_ENV, boatId: 'laser', difficulty: 'hard', speed: WIND, direction: 0, waveHeight: waves, chop: waves, waves,
    gusts: 0, shelter: false, autoRecovery: false, ironsHelp: false };
  const s = P.createState({ x: 0, y: -9000, time, theta: start, sheet: full, crewPose: 2, crewPoseBlend: 2, crewSide: -from, crewSideBlend: -from,
    vx: 2.4 * Math.cos(start), vy: 2.4 * Math.sin(start) }, env);
  const log = []; let apex = null;
  const step = (course, trim, pose, side, helm) => {
    trim -= P.clamp((Math.abs(s.heel) / D - 10) * .012, 0, .25);
    const change = trim - s.sheet, rate = P.sheetRateFor(P.configFor(s), change, true, 'hard');
    P.step(s, { steer: P.clamp(1.8 * P.wrap(s.theta - course) + 1.05 * s.omega, -helm, helm), steerDigital: false,
      trim: P.clamp(change / (rate * dt), -1, 1), trimFast: true, crewPose: pose, crew: side }, env, dt);
  };
  const heel = () => s.heel * from / D;
  for (let i = 0; i < 37 * 60 && !s.capsized; i++) {
    const t = i * dt, twa = -s.wind.twa * from / D;
    if (t < 20) step(start, full, heel() > 5 ? 3 : 2, -from, .8);
    else {
      if (apex === null && twa <= 0) apex = t;
      if (apex === null) step(target, full, twa < 25 ? 1 : 3, twa > 5 ? -from : from, 1);
      else step(target, twa > -25 ? ease : full, heel() < -5 ? 3 : 2, from, 1);
    }
    log.push({ t, v: Math.hypot(s.vx, s.vy) });
  }
  const mean = (a, b) => { const list = log.filter(q => q.t >= a && q.t < b); return list.reduce((sum, q) => sum + q.v / list.length, 0); };
  const entry = mean(apex - 5, apex - 3), slow = log.findIndex(q => q.t > apex - 3 && q.v < .8 * entry);
  const again = slow < 0 ? 0 : (log.slice(slow).find(q => q.t > apex && q.v >= .8 * entry)?.t ?? Infinity) - apex;
  return { from, full, ease, entry, mean: mean(apex - 5, apex + 5), share: mean(apex - 5, apex + 5) / entry, again, capsized: s.capsized };
}

test('the Laser tacks at the speed that twelve measured tacks held', () => {
  const runs = [];
  for (const from of [1, -1]) for (const full of [.93, .97, 1]) for (const ease of [.6, .8]) runs.push(tack({ from, full, ease, time: 0, waves: 0 }));
  const mean = key => runs.reduce((sum, run) => sum + run[key] / runs.length, 0), told = JSON.stringify(runs);
  assert.ok(runs.every(run => !run.capsized), told);
  // Flat water. How high the sea stood on the day is not told.
  assert.ok(Math.abs(mean('mean') / 2.09 - 1) < .15, `mean ${mean('mean')} m/s`);
  assert.ok(Math.abs(mean('entry') / 2.43 - 1) < .15, `entry ${mean('entry')} m/s`);
  assert.ok(mean('share') > .87 * .85, `share ${mean('share')}`);
  // She needs some two seconds more than the elite sailor of the paper did.
  for (const run of runs) assert.ok(run.again < 5.6, `${run.again} s: ${JSON.stringify(run)}`);
});
