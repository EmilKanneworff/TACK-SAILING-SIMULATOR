'use strict';

const test = require('node:test'), assert = require('node:assert/strict');
const { TIERS, AutoLevel, Pace, Meter } = require('../assets/performance-level.js');

/* A computer as the game meets it: the processor's and the graphics card's time
   for one picture at each level, and how often the screen shows one. */
function sail(auto, { cpu, gpu, screen = 60, timer = true, limit = 0 }, seconds) {
  const moves = [], every = 1000 / Math.min(screen, limit || screen); let at = auto.step;
  for (let ms = 0; ms < seconds * 1000;) {
    const tier = TIERS.indexOf(auto.tier), work = cpu * (1 - .10 * tier) * (1 - .08 * auto.detail), card = gpu * [1, .6, .25, .14][tier];
    const took = Math.max(1, Math.ceil(Math.max(work, card) / every - 1e-6)) * every; ms += took;
    auto.physicsMs += work * .3; auto.drawMs += work * .6;
    auto.frame(took / 1000, { gpuMs: timer ? card : null, limit });
    if (auto.step !== at) { at = auto.step; moves.push([ms / 1000, auto.tier, auto.detail, auto.sharp]); }
  }
  return moves;
}

test('a strong computer climbs to High and stays there', () => {
  const auto = new AutoLevel(), moves = sail(auto, { cpu: 5, gpu: 6 }, 300);
  assert.equal(auto.tier, 'high'); assert.equal(auto.detail, 0); assert.equal(moves.length, 1);
});

test('a very slow computer is down where it can sail within the first seconds, and is not tried again and again', () => {
  const auto = new AutoLevel(), moves = sail(auto, { cpu: 21, gpu: 70 }, 900);
  const settled = moves.findIndex(([, tier]) => tier === 'minimum');
  assert.ok(moves[settled][0] < 8, JSON.stringify(moves));
  // One try after ten seconds of calm, then after 30, 90, 270 ...
  assert.ok(moves.length < 16, JSON.stringify(moves));
  assert.ok(moves.filter(([at]) => at > 450).length <= 4, JSON.stringify(moves));
});

test('the extra sharpness is the first thing given up, and the last to come back', () => {
  const auto = new AutoLevel({ tier: 'high', detail: 0 });
  assert.equal(auto.sharp, true);
  const [first] = sail(auto, { cpu: 4, gpu: 22 }, 9);
  assert.deepEqual(first.slice(1), ['high', 0, false]);
  // Room again: the card is fast once more.
  const back = sail(auto, { cpu: 4, gpu: 4 }, 900);
  assert.equal(auto.tier, 'high'); assert.equal(auto.detail, 0); assert.equal(auto.sharp, true);
  assert.deepEqual(back.at(-1).slice(1), ['high', 0, true]);
  assert.ok(back.slice(0, -1).every(([, , , sharp]) => !sharp), JSON.stringify(back));
});

test('a level that was saved without its sharpness is remembered so', () => {
  assert.equal(new AutoLevel({ tier: 'high', detail: 0, sharp: false }).sharp, false);
  assert.equal(new AutoLevel({ tier: 'high', detail: 0 }).sharp, true);
});

test('a slow processor gives up small things first and then the reflections', () => {
  const auto = new AutoLevel({ tier: 'high', detail: 0 }), moves = sail(auto, { cpu: 30, gpu: 3 }, 9);
  assert.deepEqual(moves.slice(0, 4).map(([, tier, detail]) => [tier, detail]), [['high', 0], ['high', 1], ['high', 2], ['balanced', 2]]);
});

for (const timer of [true, false]) test('a screen that shows 30 pictures costs nothing in looks' + (timer ? '' : ', also without a clock on the graphics card'), () => {
  const auto = new AutoLevel(); sail(auto, { cpu: 4, gpu: 4, screen: 30, timer }, 60);
  assert.ok(TIERS.indexOf(auto.tier) <= 1, auto.tier); assert.equal(auto.detail, 0);
});

test('a chosen limit of 30 is the goal, not a sign of trouble', () => {
  const auto = new AutoLevel(); sail(auto, { cpu: 20, gpu: 12, limit: 30 }, 60);
  assert.equal(auto.tier, 'high'); assert.equal(auto.detail, 0);
});

test('a break is not counted as a slow second', () => {
  const auto = new AutoLevel(); sail(auto, { cpu: 5, gpu: 6 }, 3);
  for (let i = 0; i < 5; i++) { auto.pause(); auto.frame(4); auto.frame(.016); }
  assert.equal(auto.tier, 'balanced'); assert.equal(auto.slow, 0);
});

test('a freeze or new shaders do not turn anything down', () => {
  const auto = new AutoLevel({ tier: 'high', detail: 0 }); auto.frame(0);
  for (let second = 0; second < 6; second++) {
    for (let i = 0; i < 70; i++) auto.frame(1 / 60);
    auto.frame(3); auto.frame(.2, { built: true });
  }
  assert.equal(auto.tier, 'high'); assert.equal(auto.sharp, true); assert.equal(auto.slow, 0);
});

test('a machine that only stalls is still found to be slow', () => {
  const auto = new AutoLevel({ tier: 'high', detail: 0 }); auto.frame(0);
  for (let i = 0; i < 40; i++) auto.frame(.7);
  assert.notEqual(auto.tier, 'high');
});

test('a smaller picture is tried before a level that needs new shaders', () => {
  const auto = new AutoLevel({ tier: 'high', detail: 0 }), moves = [];
  auto.frame(0);
  for (let i = 0; i < 800 && auto.tier === 'high'; i++) {
    if (auto.frame(.025, { gpuMs: 22 })) moves.push([auto.tier, auto.sharp, auto.small]);
  }
  assert.deepEqual(moves.filter((m, i) => String(m) !== String(moves[i - 1])),
    [['high', true, false], ['high', false, false], ['high', false, true], ['balanced', false, true]]);
  assert.equal(new AutoLevel({ tier: 'low', detail: 0, small: true }).scale, .8);
});

test('the limit holds on every kind of screen', () => {
  for (const [screen, limit, expected] of [[60, 60, 60], [60, 30, 30], [120, 60, 60], [144, 60, 60], [144, 30, 30], [75, 60, 60], [50, 60, 50], [60, 0, 60], [120, 0, 120]]) {
    const pace = new Pace(); let shown = 0;
    // The browser's clock is never quite even.
    for (let i = 0; i < screen * 20; i++) if (pace.due(500 + i * 1000 / screen + .3 * Math.sin(i * 7.1), limit)) shown++;
    assert.ok(Math.abs(shown / 20 - expected) < 1.2, screen + ' Hz, limit ' + limit + ': ' + shown / 20);
  }
});

test('the meter tells the rate and the slowest hundredth of the last ten seconds', () => {
  const meter = new Meter(); for (let i = 0; i < 10; i++) meter.add(16); assert.equal(meter.read(), null);
  for (let i = 0; i < 2000; i++) meter.add(i % 100 ? 16 : 50);
  const { fps, low } = meter.read();
  assert.ok(Math.abs(fps - 1000 / 16.34) < 1); assert.ok(low < 26 && low > 19, String(low));
  assert.ok(meter.times.length < 700);
});
