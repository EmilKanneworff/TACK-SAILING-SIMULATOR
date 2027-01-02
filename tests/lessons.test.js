'use strict';
// The lessons are data, and a step ends only when what it asks for has held.
const test = require('node:test'), assert = require('node:assert/strict');
const { LESSONS, check } = require('../assets/lessons.js');

test('five lessons, each with a title; a ready one ends with Prøv selv', () => {
  assert.equal(LESSONS.length, 5);
  for (const lesson of LESSONS) {
    assert.ok(lesson.title && lesson.about);
    if (!lesson.steps) continue;
    assert.equal(lesson.steps.at(-1).title, 'Prøv selv');
    for (const step of lesson.steps) assert.ok(step.text.length <= 130, step.text);
    // No boat is named: a lesson works on every sailing boat.
    assert.doesNotMatch(JSON.stringify(lesson), /boatId|laser|yacht|skiff/i);
  }
});

test('a step ends after the hold; a short slip is forgiven, a long one is not', () => {
  const until = { word: 'good', hold: 2 }, run = words => { const memo = {}; return words.map((word, time) => check(until, { word, heading: 0, time }, memo)).indexOf(true); };
  assert.equal(run([0, 0, 0]), 2);
  assert.equal(run([0, 0, 1, 0, 0]), 4);
  assert.equal(run([0, 0, 1, 1, 1, 1, 0, 0, 0]), 8);
});

test('no word is not a good trim', () => {
  assert.equal(check({ word: 'good' }, { word: null, heading: 0, time: 0 }, {}), false);
  assert.equal(check({ word: 'good' }, { word: undefined, heading: 0, time: 0 }, {}), false);
});

test('Prøv selv asks for a turn first, measured the short way round', () => {
  const memo = {}, until = { turned: 25, word: 'good' };
  assert.equal(check(until, { word: 0, heading: 3.1, time: 0 }, memo), false);
  assert.equal(check(until, { word: 0, heading: -3.1, time: 1 }, memo), false);
  assert.equal(check(until, { word: 1, heading: 2.5, time: 2 }, memo), false);
  assert.equal(check(until, { word: 0, heading: 2.5, time: 3 }, memo), true);
});

// At the start most boats already ask to be hauled: the step is not done until
// the player has let the sheet out.
test('a step about the sheet waits for the sheet to be there', () => {
  const step = LESSONS[0].steps.find(s => s.until?.word === 'haul'), memo = {};
  for (const time of [0, 5]) assert.equal(check(step.until, { word: 1, trim: .5, heading: 0, time }, memo), false);
  check(step.until, { word: 1, trim: 0, heading: 0, time: 6 }, memo);
  assert.equal(check(step.until, { word: 1, trim: 0, heading: 0, time: 8 }, memo), true);
});

const run = (until, rows) => { const memo = {}; return rows.map((row, time) => check(until, { heading: 0, time, ...row }, memo)).indexOf(true); };

test('a tack is through the wind, not a gybe', () => {
  const at = twa => ({ twa, speed: 3 });
  assert.equal(run({ tacked: true }, [at(-50), at(-20), at(10), at(45)]), 3);
  assert.equal(run({ tacked: true }, [at(-150), at(-178), at(175), at(150)]), -1);
});

test('a tack she stalled in does not count; she sails on and goes again', () => {
  const at = (twa, speed) => ({ twa, speed });
  const until = { tacked: true, speed: 2, kept: .5 };
  const lay = (n, twa, speed) => Array(n).fill(at(twa, speed));
  // A moment without way is no stall.
  assert.equal(run(until, [at(-60, 3), at(-10, .2), at(50, 2.5)]), 2);
  assert.equal(run(until, [at(-60, 3), ...lay(8, -10, .2), at(50, .3), at(50, 2.5)]), -1);
  assert.equal(run(until, [at(-60, 3), ...lay(8, -10, .2), at(50, 2.5), at(0, 1), at(-50, 2.2)]), 11);
});

test('a puff is the next one, and it is eased out and hauled in again', () => {
  const at = (puff, trim) => ({ puff, trim });
  assert.equal(run({ puff: true }, [at(true, .5), at(false, .5), at(true, .5)]), 2);
  assert.equal(run({ ride: .06 }, [at(false, .5), at(true, .5), at(true, .4), at(false, .4), at(false, .47)]), 4);
  assert.equal(run({ ride: .06 }, [at(false, .5), at(false, .4), at(false, .5)]), -1);
});

test('giving way is what the practice boat says', () => {
  assert.equal(run({ gave: true }, [{}, { meet: {} }, { meet: { failed: 'hit' } }, { meet: { gave: true } }]), 3);
});
