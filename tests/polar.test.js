'use strict';
// Boat speeds on flat water against published figures.
//
// Racer 32 and Turbåd 43: velocity predictions from ORC certificates 2024, a
// Melges 32 (ITA177M32) and a Sun Odyssey 439 (ESP10717). ORC wind is measured
// 10 m above the water, the game's at 2 m, so it is converted with the game's
// own marine wind profile.
// Tolerance: 47 cruisers of 12.5 to 13.7 m and 8.5 to 11.5 t with an asymmetric
// spinnaker lie within 12 % of their median at 6 knots and 10 % above.
// The Racer sails with four in trapezes, 309 kg lighter than the certificate.
// Where she is close to planing that is worth about 3 % more.
//
// Laser: Day (2017), "Performance prediction for sailing dinghies", figure 5
// and 8: best speed made good to windward and to leeward for an 80 kg sailor,
// and 6.3 knots at 60 degrees as measured by Binns (2002). The wind is that at
// the sail's centre, 3.4 m up. Her measured 7.4 knots on a beam reach and 6.7
// on a run include surfing, which the author's flat-water prediction leaves out.
// The Laser is held to the same 12 %.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const sim = createSimulation(), P = sim.physics, D = P.DEG;
const KNOT = 1852 / 3600, profile = z => Math.log(z / .0002) / Math.log(2 / .0002);

function sail(boatId, wind, height, twa, trim, kite) {
  const theta = (90 - twa) * D, way = wind > 10 ? 3 : 2;
  const env = { ...P.DEFAULT_ENV, boatId, windReferenceHeight: 2, difficulty: 'easy', speed: wind * KNOT / profile(height),
    direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, helmHold: true };
  const s = sim.createBoat(boatId, { x: 0, y: -13000, theta, vx: way * Math.cos(theta), vy: way * Math.sin(theta),
    sheet: P.sheetFromTrim(trim, boatId), crewPose: 2 }, env);
  let speed = 0, held = 0;
  for (let i = 0; i < 45 * 60; i++) {
    const off = P.wrap(theta - s.theta);
    held = Math.abs(off) < .2 ? P.clamp(held + off / 60, -.5, .5) : 0;
    sim.stepBoat(s, { steer: P.clamp(-3.2 * off + 1.3 * s.omega - 1.1 * held, -1, 1), steerDigital: false, trim: 0, crewPose: 2,
      difficulty: 'easy', spinnaker: !!kite, downwindType: kite }, env, 1 / 60);
    if (s.capsized) return 0;
    if (i >= 39 * 60) speed += Math.hypot(s.vx, s.vy) / KNOT / 360;
  }
  return Math.abs(P.wrap(theta - s.theta)) < 8 * D ? speed : 0;
}
const best = (boatId, wind, height, twa, options) =>
  Math.max(...options.map(([trim, kite]) => sail(boatId, wind, height, twa, trim, kite)));
const near = (value, reference, low, high, label) =>
  assert.ok(value > reference * (1 - low) && value < reference * (1 + high), `${label}: ${value.toFixed(2)} kn, reference ${reference}`);

const COURSES = { 60: [[.6], [.75], [.88], [1]], 90: [[.3], [.42], [.54], [.66]], 150: [[.02, 'gennaker'], [.12, 'gennaker'], [.24, 'gennaker']] };
for (const [boatId, name, polar] of [
  ['dinghy', 'Racer 32', { 6: { 60: 6.75, 90: 6.83, 150: 5.17 }, 12: { 60: 7.86, 90: 8.79, 150: 8.28 }, 20: { 60: 8.32, 90: 10.16, 150: 14.29 } }],
  ['yacht', 'Turbåd 43', { 6: { 60: 5.21, 90: 5.64, 150: 4.16 }, 12: { 60: 7.57, 90: 8.08, 150: 7.15 }, 20: { 60: 8.24, 90: 8.87, 150: 8.67 } }],
]) test(`${name} sails at her certificate's speeds in light, moderate and strong wind`, () => {
  for (const wind of [6, 12, 20]) for (const twa of [60, 90, 150]) {
    const spread = wind === 6 ? .12 : .10, light = boatId === 'dinghy' && wind === 20 && twa > 60 ? .03 : 0;
    // With sails of cloth the jib sends the air down onto the Racer's main, and
    // in 6 knots at 60 degrees she makes 12.3 % less than the certificate (the
    // old fixed sail 6 %). The owner accepted this on 26 December 2026.
    const cloth = boatId === 'dinghy' && wind === 6 && twa === 60 ? .005 : 0;
    near(best(boatId, wind, 10, twa, COURSES[twa]), polar[wind][twa], spread + cloth, spread + light, `${name} ${wind} kn ${twa}°`);
  }
});

test('the Laser makes good to windward and to leeward what her measured polars say', () => {
  for (const [wind, upwind, downwind] of [[6, 2.67, 2.96], [12, 3.73, 5.2], [16, 3.81, 6.73]]) {
    const up = Math.max(...[40, 45, 50].map(twa => best('laser', wind, 3.4, twa, [[.75], [.88], [1]]) * Math.cos(twa * D)));
    const down = Math.max(...[160, 170, 175].map(twa => -best('laser', wind, 3.4, twa, [[.02], [.12]]) * Math.cos(twa * D)));
    near(up, upwind, .12, .12, `Laser to windward ${wind} kn`);
    near(down, downwind, .12, .12, `Laser to leeward ${wind} kn`);
  }
  // Her best sheet here lies between .6 and .75: eased she luffs, hauled in she stalls,
  // and a sail of cloth pays more for either than the old one did.
  near(best('laser', 12, 3.4, 60, [...COURSES[60], [.67]]), 6.3, .1, .1, 'Laser 12 kn 60°');
  near(best('laser', 12, 3.4, 90, COURSES[90]), 7.4, .15, 0, 'Laser 12 kn 90°');
});
