'use strict';
// Keys 1, 2 and 3 move the people fore and aft on a motor boat only where they
// weigh enough to trim her: decided from each boat's own figures.
const test = require('node:test'), assert = require('node:assert/strict');
const sim = require('../assets/simulation/node').createSimulation(), B = sim.profiles;

test('only motor boats where the people weigh at least 30 % of her get the weight keys', () => {
  const motor = Object.keys(B.CONFIGS).map(id => B.get(id)).filter(c => c.kind === 'motor' && !c.sailboard);
  assert.ok(motor.length > 5);
  for (const c of motor) {
    const share = ((c.crewMass || 0) + (c.guestMass || 0)) / c.mass;
    assert.equal(sim.powerboat.weightShifts(c), share >= .30, `${c.id} ${(share * 100).toFixed(1)} %`);
  }
  // Today that is the small inflatable alone.
  assert.deepEqual(motor.filter(sim.powerboat.weightShifts).map(c => c.id), ['gummi']);
  for (const id of Object.keys(B.CONFIGS)) if (B.get(id).kind !== 'motor') assert.equal(sim.powerboat.weightShifts(B.get(id)), false, id);
});
