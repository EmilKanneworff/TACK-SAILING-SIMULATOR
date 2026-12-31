'use strict';
// A heavy anchor on the bottom: it falls to the real depth, lies there, holds by
// the line that is out against the depth, and Stop holds that length.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');

const P0 = createSimulation().physics;
const calm = { direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'hard' };
const bare = { difficulty: 'hard', steer: 0, trim: 0, sheetTarget: 0, rig: { mainDown: true, jibDown: true } };

// A yacht over a level bottom, bow 35 degrees off the wind from the north.
function anchoring(wind, depth = 10, boatId = 'yacht') {
  const sim = createSimulation();
  sim.terrain.heightAt = () => -depth;
  const env = { ...calm, speed: wind, boatId };
  const s = sim.createBoat(boatId, { x: 0, y: -5000, vx: 0, vy: 0, theta: P0.wrap(Math.PI / 2 + 35 * Math.PI / 180) }, env);
  const read = () => sim.gear.read(s, env).anchor;
  const run = (gear, seconds, each) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { sim.stepBoat(s, { ...bare, gear }, env, 1 / 60); each?.(i / 60); }
    return read();
  };
  return { s, run, read, sim };
}

test('the anchor falls to the bottom at a believable rate and stays where it landed', () => {
  const boat = anchoring(8);
  let landed = null;
  boat.run({ anchor: true, rode: 130 }, 8, t => { if (landed === null && boat.s.gear.anchor.fall == null) landed = { t, x: boat.s.gear.anchor.x, y: boat.s.gear.anchor.y }; });
  // Some 11 m from the roller to the bottom at 2.4 m/s.
  assert.ok(landed.t > 4 && landed.t < 7, String(landed.t));
  const a = boat.read();
  assert.equal(a.line[0].height.toFixed(1), '-10.0');
  assert.ok(Math.hypot(a.x - landed.x, a.y - landed.y) < .1);
});

test('the line runs while it is let run, and Stop holds its length', () => {
  const boat = anchoring(8);
  const early = boat.run({ anchor: true, rode: 130 }, 10), later = boat.run({ anchor: true, rode: 130 }, 8);
  assert.equal(later.stage, 'paying');
  assert.ok(later.rode > early.rode + 15, early.rode + ' ' + later.rode);
  const at = later.rode, held = boat.run({ anchor: true, rode: at }, 90);
  assert.ok(Math.abs(held.rode - at) < .1 && held.run === 0, at + ' ' + held.rode);
  // Rode to the depth from the roller.
  assert.ok(Math.abs(held.scope - at / (10 + P0.bodyPoint(boat.s, boat.sim.gear.bowPoint(boat.sim.profiles.get('yacht'))).z)) < .05);
});

test('Stop while it is still falling leaves only just enough to reach the bottom', () => {
  const boat = anchoring(8);
  boat.run({ anchor: true, rode: 130 }, 2);
  const a = boat.run({ anchor: true, rode: boat.read().rode }, 30);
  assert.ok(a.rode >= 10 && a.rode < 13, String(a.rode));
});

test('scope decides: two times the depth drags far in a hard wind, five and seven times set and hold', () => {
  const lie = scope => {
    const boat = anchoring(16);
    // Scope is the line against the depth from the roller, so it follows how
    // high her bow stands on the water.
    const roller = 10 + P0.bodyPoint(boat.s, boat.sim.gear.bowPoint(boat.sim.profiles.get('yacht'))).z;
    let landed = null;
    const a = boat.run({ anchor: true, rode: scope * roller }, 150, () => { const g = boat.s.gear.anchor; if (!landed && g.fall == null) landed = { x: g.x, y: g.y }; });
    return { ...a, moved: Math.hypot(a.x - landed.x, a.y - landed.y) };
  };
  const [short, five, seven] = [2, 5, 7].map(lie);
  assert.ok(short.moved > 8, String(short.moved));
  for (const a of [five, seven]) assert.ok(a.moved < 5 && a.holding, a.moved + ' ' + a.stage);
});

test('hauling in brings her up over the anchor before it breaks out', () => {
  const boat = anchoring(8);
  boat.run({ anchor: true, rode: 57 }, 90);
  let broke = null;
  boat.run({}, 60, () => { const g = boat.s.gear?.anchor; if (g?.fall != null) broke ??= g.rode; });
  assert.equal(boat.read().stage, 'stowed');
  // Of 57 m, some two times the depth was left when it came off the bottom.
  assert.ok(broke < 26, String(broke));
});
