'use strict';
// The foilers leave out work whose answer is already known. Each short cut is
// compared here with the full reckoning, and must give the very same numbers.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const D = Math.PI / 180;

function sailing(id, extra = {}, field = {}, steps = 90) {
  const sim = createSimulation();
  const env = { boatId: id, speed: 11, direction: 90, gusts: .3, waveHeight: .9, chop: .5,
    shelter: false, difficulty: 'hard', autoRecovery: false, ...field };
  const s = sim.createBoat(id, { x: 0, y: -5000, theta: 1.9, sheet: .52,
    vx: 11 * Math.cos(1.9), vy: 11 * Math.sin(1.9), ...extra }, env);
  for (let i = 0; i < steps; i++) sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2 }, env, 1 / 60);
  return { sim, s, env };
}
// The sea of this instant, told that no water stands higher than the highest
// wave around the boat, and told nothing. With the first there is no slack:
// a point passed over a little too early is a wet one. With the second every
// point of the boat has to look at the water below.
function seas({ sim, s, env }) {
  const sea = { ...sim.physics.environment(env), waveCurrent: s.seaState,
    waveCurrentRate: s.seaStateRate || 0, waveProfile: s.waveProfile };
  const water = sim.physics.waterForInstant(s.time, sea);
  let highest = -Infinity;
  for (let x = -16; x <= 16; x += .4) for (let y = -16; y <= 16; y += .4)
    highest = Math.max(highest, water.height(s.x + x, s.y + y, s.time, sea));
  assert.ok(highest > 0 && highest < water.crest, `${highest} ${water.crest}`);
  return { known: { ...water, crest: highest + .02 }, unknown: { ...water, crest: Infinity } };
}
const plain = value => JSON.parse(JSON.stringify(value));
// A load pass writes to the foils, so each one starts from its own copy.
const foilLoads = ({ sim, s, env }, water, stations) => {
  const own = structuredClone(s), { items, ...loads } = sim.foils.foilLoads(own, env, 0, water, stations);
  return plain({ loads, foils: own.foils });
};

for (const id of ['ac72', 'ac75']) {
  test(`${id}: what stands above the highest crest is passed over without changing a load`, () => {
    for (const [pose, extra] of Object.entries({ flying: {}, low: { heave: -.4 }, pressed: { heel: 25 * D },
      'nose down': { pitch: -8 * D }, capsized: { heel: 100 * D, heave: .2 } })) {
      const boat = sailing(id), { sim, s, env } = boat;
      Object.assign(s, extra);
      const { known, unknown } = seas(boat), mass = sim.foils.massProperties(s);
      const hull = water => plain(sim.foils.hullLoads(s, env, mass, true, water));
      assert.deepEqual(hull(known), hull(unknown), `${id} ${pose} hull`);
      assert.deepEqual(foilLoads(boat, known), foilLoads(boat, unknown), `${id} ${pose} foils`);
    }
  });

  test(`${id}: a foil placed once gives the loads of one placed anew`, () => {
    const boat = sailing(id), { s } = boat, { known } = seas(boat), stations = {};
    foilLoads(boat, known, stations);
    // The flaps move and air is drawn down. One arm starts to rise.
    for (const foil of Object.values(s.foils)) {
      foil.flap += .02; foil.ventilation = .3;
      if (foil.flapInner != null) { foil.flapInner += .03; foil.flapOuter -= .01; }
    }
    s.foils.port.arm += .05; s.foils.port.armRate = .2;
    assert.deepEqual(foilLoads(boat, known, stations), foilLoads(boat, known));
  });

  test(`${id}: a flap asked twice gives the answer of a new section`, () => {
    const { sim, s } = sailing(id), c = sim.profiles.get(id), F = sim.foils;
    for (const part of s.foils.port.parts.concat(s.foils.starboard.parts)) {
      const ask = (section, wanted) => F.foilFlapTarget({ section }, wanted, c.foilFlapMin, c.foilFlapMax, part.flap);
      ask(part.section, Infinity);
      for (const wanted of [-4e4, 0, 2e4, 9e4]) assert.deepEqual(ask(part.section, wanted), ask({ ...part.section }, wanted));
      // Another present angle is another question.
      const turned = section => F.foilFlapTarget({ section }, 2e4, c.foilFlapMin, c.foilFlapMax, part.flap + .01);
      assert.deepEqual(turned(part.section), turned({ ...part.section }));
    }
  });
}

test('a foiler keeps no pose, sea or water from another boat', () => {
  const alone = sailing('ac75', {}, {}, 60), sim = createSimulation(), pair = ['ac72', 'ac75'].map(id => {
    const env = { ...alone.env, boatId: id, ...(id === 'ac72' ? { waveHeight: 2, speed: 8 } : {}) };
    return { env, s: sim.createBoat(id, { x: 0, y: -5000, theta: 1.9, sheet: .52,
      vx: 11 * Math.cos(1.9), vy: 11 * Math.sin(1.9) }, env) };
  });
  for (let i = 0; i < 60; i++) for (const { s, env } of pair) sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2 }, env, 1 / 60);
  assert.deepEqual(plain(pair[1].s), plain(alone.s));
});
