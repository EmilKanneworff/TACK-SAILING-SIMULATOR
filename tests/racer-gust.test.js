'use strict';
// A strong gust on a run under gennaker. With the sheets held the racer goes over
// and rounds up; easing or bearing away in time keeps her on her feet.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), P = sim.physics, D = P.DEG;
const kite = { spinnaker: true, downwindType: 'gennaker' };

// Holds a course over the open sea in a wind that changes with time, given at the
// height the settings use. `x` moves her to another place among the waves.
function sail({ wind, side = 1, x = 0, seconds, difficulty = 'hard', waves, twa = () => 140, controls = () => ({}) }) {
  const env = { ...P.DEFAULT_ENV, boatId: 'dinghy', difficulty, speed: wind(0), direction: 0, gusts: 0, waveHeight: waves, chop: .1, shelter: false, ironsHelp: false, autoRecovery: false };
  delete env.waves;
  const course = t => (90 - side * twa(t)) * D, start = course(0);
  const boat = P.createState({ x, y: -13000, theta: start, sheet: .2, crewPose: 2, vx: 4 * Math.cos(start), vy: 4 * Math.sin(start) }, env);
  const log = [];
  for (let i = 0; i < seconds * 60; i++) {
    const t = i / 60, lee = Math.sign(boat.boom || 1), heel = boat.heel * lee / D;
    env.speed = wind(t);
    const steer = P.clamp(2.1 * P.wrap(boat.theta - course(t)) + 1.3 * boat.omega, -1, 1);
    P.step(boat, { steer, steerDigital: false, crew: -lee, crewPose: heel > 8 ? 3 : heel > 3 ? 2 : 1, sheetTarget: .2, ...kite, ...controls(t, heel) }, env, 1 / 60);
    if (i % 15 === 0) log.push({ t, heel, twa: Math.abs(boat.wind.twa) / D, fill: boat.spinnaker.fill, phase: boat.spinnaker.phase });
  }
  return log;
}

// From 9 to 15.4 m/s at ten metres' height in a second and a half, like the gust that
// lays the filmed J/70 on her side in seven seconds (youtu.be/wjvKdHgeulc). The
// sailor acts half a second after she passes twenty degrees.
const GUST = 14, gust = t => (9 + 6.4 * Math.max(0, Math.min(1, (t - GUST) / 1.4))) / 1.175;
const PLACES = [[0, 1], [173, -1], [346, 1], [519, -1]];
function struck([x, side], act, difficulty) {
  let seen = Infinity;
  const acts = t => act === 'late' ? t > 26 : t > seen + .5;
  return sail({ wind: gust, waves: .8, side, x, seconds: 36, difficulty, twa: t => act === 'bear away' && acts(t) ? 158 : 140, controls: (t, heel) => {
    if (t > GUST && heel > 20) seen = Math.min(seen, t);
    return acts(t) && (act === 'ease' || act === 'late') ? { trimKey: -1, trimFast: true, sheetTarget: 0 } : {};
  } });
}
const peak = (log, from = GUST, to = 26) => Math.max(...log.filter(q => q.t > from && q.t < to).map(q => q.heel));

test('a strong gust lays the racer on her side with the sheets held, and easing or bearing away saves her', () => {
  const peaks = {}, runs = {};
  for (const act of ['hold', 'ease', 'bear away', 'late']) {
    runs[act] = PLACES.map(place => struck(place, act));
    peaks[act] = runs[act].map(log => peak(log));
  }
  const seen = JSON.stringify(peaks), over = act => peaks[act].filter(heel => heel > 45).length;
  assert.ok(over('hold') >= 3, 'held she broaches ' + seen);
  assert.equal(over('ease'), 0, 'eased she does not ' + seen);
  assert.ok(over('bear away') <= 1, 'borne away she seldom does ' + seen);
  for (const log of runs.late) assert.ok(peak(log, 34, 36) < 35, 'she stands up once the sheet is eased ' + peak(log, 34, 36));
});

test('on easy the trimmer lets the sheet run by himself', () => {
  for (const place of PLACES) {
    const heel = peak(struck(place, 'hold', 'easy'), GUST, 36);
    assert.ok(heel < 45, place + ' heeled ' + heel);
  }
});

test('in an ordinary breeze she stays on her feet with nobody easing, and the trimmer hauls in again after a word', () => {
  const breeze = t => 7.6 + 1.6 * Math.sin(t * .9);
  for (const [x, side] of PLACES.slice(0, 2)) {
    const log = sail({ wind: breeze, waves: .5, side, x, seconds: 60 }).filter(q => q.t > 10);
    assert.ok(peak(log, 10, 60) < 32 && log.every(q => Math.abs(q.twa - 140) < 25), 'held ' + peak(log, 10, 60));
  }
  // Reaching high and pressed she is eased for a moment; the sail must fill again.
  const reach = sail({ wind: () => 7.2, waves: .4, seconds: 50, twa: () => 110, controls: t => t > 20 && t < 21.5 ? { trimKey: -1, trimFast: true, sheetTarget: 0 } : {} });
  assert.ok(Math.min(...reach.filter(q => q.t > 20 && q.t < 25).map(q => q.fill)) < .5, 'let run');
  assert.ok(reach.filter(q => q.t > 35).every(q => q.fill > .6 && q.phase === 'up'), 'and drawing again');
});
