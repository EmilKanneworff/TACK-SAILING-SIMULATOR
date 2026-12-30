'use strict';
// The racing rules (Kapsejladsreglerne 2025-2028) as the computer boats use
// them: who keeps clear, the zone, the start sequence and the penalty turns.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../assets/race-rules.js');

const D = Math.PI / 180, N = 90 * D;                 // wind from the north
const boat = (x, y, deg, o = {}) => ({ x, y, heading: deg * D, speed: 3, length: 4.2, ...o });
const PORT_UP = 45, STARBOARD_UP = 135;              // close-hauled headings in this wind

test('the tack follows the wind over the boat, and the boom when dead downwind', () => {
  assert.equal(R.tackOf(boat(0, 0, PORT_UP), N), 'port');
  assert.equal(R.tackOf(boat(0, 0, STARBOARD_UP), N), 'starboard');
  assert.equal(R.tackOf(boat(0, 0, 270, { boomSide: 'port' }), N), 'starboard');
  assert.equal(R.tackOf(boat(0, 0, 90), N), null, 'head to wind she has no tack');
});

test('rule 10: port keeps clear of starboard, whichever is a or b', () => {
  // Tracks cross at (10, 10); the starboard boat gets there first.
  const port = boat(0, 0, PORT_UP), starboard = boat(19, 1, STARBOARD_UP);
  const r = R.rightOfWay(port, starboard, { windFrom: N });
  assert.equal(r.keepClear, 'a'); assert.equal(r.rule, '10');
  assert.ok(r.margin < 0, 'they would collide');
  assert.equal(r.action, 'bear-away', 'she passes astern of the starboard boat');
  const s = R.rightOfWay(starboard, port, { windFrom: N });
  assert.equal(s.keepClear, 'b'); assert.equal(s.rule, '10');
});

test('rule 10: a port boat just ahead on the beat tacks instead (lee-bow)', () => {
  const port = boat(1, 1, PORT_UP), starboard = boat(20, 0, STARBOARD_UP);
  const r = R.rightOfWay(port, starboard, { windFrom: N });
  assert.equal(r.keepClear, 'a'); assert.equal(r.action, 'tack');
});

test('rule 10: a port boat well clear ahead just holds her course', () => {
  const r = R.rightOfWay(boat(0, 30, PORT_UP), boat(20, 0, STARBOARD_UP), { windFrom: N });
  assert.equal(r.keepClear, 'a'); assert.equal(r.action, 'hold'); assert.ok(r.margin > 0);
});

test('rule 11: overlapped on the same tack, windward keeps clear and luffs away', () => {
  const h = STARBOARD_UP * D, lee = [Math.cos(h + N), Math.sin(h + N)]; // port side is lee on starboard
  const windward = boat(0, 0, STARBOARD_UP), leeward = boat(lee[0] * 1.5, lee[1] * 1.5, STARBOARD_UP - 6);
  const r = R.rightOfWay(windward, leeward, { windFrom: N });
  assert.equal(r.overlap, true);
  assert.equal(r.keepClear, 'a'); assert.equal(r.rule, '11'); assert.equal(r.action, 'luff');
});

test('rule 12: clear astern keeps clear; right behind she slows', () => {
  const ahead = boat(0, 0, STARBOARD_UP), d = [Math.cos(STARBOARD_UP * D), Math.sin(STARBOARD_UP * D)];
  const astern = boat(-d[0] * 6, -d[1] * 6, STARBOARD_UP, { speed: 4 });
  const r = R.rightOfWay(astern, ahead, { windFrom: N });
  assert.equal(r.overlap, false); assert.equal(r.keepClear, 'a'); assert.equal(r.rule, '12');
  assert.equal(r.action, 'slow');
});

test('rule 13: a tacking boat keeps clear, even of a port boat', () => {
  const r = R.rightOfWay(boat(0, 0, 90, { tacking: true }), boat(8, -2, PORT_UP), { windFrom: N });
  assert.equal(r.keepClear, 'a'); assert.equal(r.rule, '13');
});

test('rule 17: a leeward boat that came from astern must not sail above her proper course', () => {
  const h = STARBOARD_UP * D, lee = [Math.cos(h + N), Math.sin(h + N)];
  const r = R.rightOfWay(boat(0, 0, STARBOARD_UP), boat(lee[0] * 2, lee[1] * 2, STARBOARD_UP, { overlapFrom: 'astern' }), { windFrom: N });
  assert.equal(r.rule, '11');
  assert.deepEqual(r.limit && [r.limit.boat, r.limit.rule], ['b', '17']);
});

// Running to a mark on starboard tack, the windward boat inside: rule 11 says she
// keeps clear, but rule 18 gives her mark-room, so the outside boat acts.
function atMark(length = 4.2) {
  const h = 240 * D, d = [Math.cos(h), Math.sin(h)], right = [d[1], -d[0]], k = length / 4.2;
  const outside = boat(0, 0, 240, { length });
  const inside = boat(right[0] * 1.5 * k, right[1] * 1.5 * k, 240, { length });
  const mark = { x: inside.x + (d[0] * 6 + right[0] * 2) * k, y: inside.y + (d[1] * 6 + right[1] * 2) * k };
  return { inside, outside, mark };
}

test('rule 18: the outside boat gives the inside boat mark-room in the zone', () => {
  const { inside, outside, mark } = atMark();
  const r = R.rightOfWay(inside, outside, { windFrom: N, mark });
  assert.equal(r.sectionA.rule, '11'); assert.equal(r.sectionA.keepClear, 'a', 'inside is the windward boat');
  assert.equal(r.markRoom, 'a'); assert.equal(r.keepClear, 'b'); assert.equal(r.rule, '18');
});

test('rule 18: the zone is three lengths of the boat nearest the mark, from her data', () => {
  for (const length of [4.2, 13]) {
    const { inside, outside, mark } = atMark(length);
    const z = R.markRoomAtZone(inside, outside, { windFrom: N, mark });
    assert.ok(Math.abs(z.radius - 3 * length) < 1e-9, `zone for ${length} m is ${z.radius}`);
  }
});

test('rule 18 ends when the boat with mark-room tacks (18.2(b))', () => {
  const { inside, outside, mark } = atMark();
  const r = R.rightOfWay({ ...inside, tacking: true }, outside, { windFrom: N, mark, markRoom: 'a' });
  assert.equal(r.markRoom, null); assert.equal(r.rule, '13');
});

test('rule 18 does not apply between opposite tacks on the beat: rule 10 does', () => {
  const mark = { x: 10, y: 14 };
  const r = R.rightOfWay(boat(4, 6, PORT_UP), boat(16, 6, STARBOARD_UP), { windFrom: N, mark });
  assert.equal(r.markRoom, null); assert.equal(r.rule, '10'); assert.equal(r.keepClear, 'a');
});

test('rule 14: the right-of-way boat turns away once a collision is obvious', () => {
  const r = R.rightOfWay(boat(0, 0, PORT_UP), boat(5.2, 0, STARBOARD_UP), { windFrom: N });
  assert.equal(r.keepClear, 'a'); assert.notEqual(r.rowAction, 'hold');
});

test('rule 26: the 5-4-1-0 signals', () => {
  const at = t => { const s = R.startSignal(t); return [s.phase, s.signal, s.secondsToGo]; };
  assert.deepEqual(at(0), ['warning', 'varsel', 300]);
  assert.deepEqual(at(60), ['preparatory', 'klar', 240]);
  assert.deepEqual(at(240), ['one-minute', 'et-minut', 60]);
  assert.deepEqual(at(300), ['racing', 'start', 0]);
});

const line = { a: { x: -50, y: 0 }, b: { x: 50, y: 0 } }, firstMark = { x: 0, y: 500 };
const step = (t, x, y, prev, flag) => R.startSignal(t, { boat: boat(x, y, 90, { length: 4 }), line, firstMark, flag, prev });

test('rule 29.1: over the line at the start is called back, and starts after going back', () => {
  let s = step(299, 0, -3);
  s = step(300, 0, 1, s);
  assert.equal(s.ocs, true); assert.equal(s.started, false);
  s = step(310, 0, -3, s); assert.equal(s.ocs, false, 'wholly back on the pre-start side');
  s = step(312, 0, 1, s); assert.equal(s.started, true);
});

test('rule 30.1: under the I flag a boat over in the last minute must round an end', () => {
  let s = step(250, 0, 1, null, 'I');
  assert.equal(s.mustRoundEnds, true);
  s = step(300, 0, -3, s, 'I'); s = step(305, 0, 1, s, 'I');
  assert.equal(s.started, false, 'dipping back across the line is not enough');
  s = step(320, 60, -3, s, 'I'); assert.equal(s.mustRoundEnds, false);
  s = step(330, 0, -3, s, 'I'); s = step(335, 0, 1, s, 'I');
  assert.equal(s.started, true);
});

test('rule 44: two turns for part 2, one for touching a mark, retire after serious damage', () => {
  assert.equal(R.penalty({ rule: '10' }).turns, 2);
  assert.deepEqual(R.penalty({ rule: '10' }).each, ['tack', 'gybe']);
  assert.equal(R.penalty({ rule: '31' }).turns, 1);
  assert.equal(R.penalty({ rules: ['11', '31'] }).turns, 2, '44.1(a): only the part 2 penalty');
  assert.equal(R.penalty({ rule: '18', damage: true }).retire, true);
});

test('odd input never gives NaN', () => {
  const same = R.rightOfWay(boat(0, 0, 45, { speed: 0, length: undefined }), boat(0, 0, 45, { speed: 0 }), { windFrom: N });
  for (const v of [same.margin, same.closest.distance, same.closest.time]) assert.ok(Number.isFinite(v));
  const noWind = R.rightOfWay(boat(0, 0, 45), boat(3, 3, 200), {});
  assert.ok(Number.isFinite(noWind.margin));
  assert.ok(Number.isFinite(R.startSignal(NaN).secondsToGo));
});
