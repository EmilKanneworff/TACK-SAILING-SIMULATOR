'use strict';
// The canal in Faaborg runs on under Kanalvej into the channel to the sea east of
// the harbour. A jetski and the small motorboats go through under the road, a
// mast does not, and the road is there for the car on top.
const test = require('node:test'), assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node');
const sim = createSimulation(), PORT = { cx: -5, cy: 32.5 };
// From the middle of the canal west of the road to the channel east of it.
const FROM = [124, -12.2], TO = [160, -18.8], LONG = Math.hypot(TO[0] - FROM[0], TO[1] - FROM[1]);
const AX = [(TO[0] - FROM[0]) / LONG, (TO[1] - FROM[1]) / LONG];

function run(id, throttle = .3, seconds = 14) {
  const env = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'hard', boatId: id };
  const s = sim.createBoat(id, { x: PORT.cx + FROM[0], y: PORT.cy + FROM[1], theta: Math.atan2(AX[1], AX[0]), vx: 2.5 * AX[0], vy: 2.5 * AX[1] }, env);
  const control = { difficulty: 'hard', steer: 0, trim: 0, sheetTarget: 0, crewPose: 1, rig: { mainDown: true, jibDown: true }, motor: { throttle } };
  const log = sim.contact.trace(true), struck = new Set();
  try {
    for (let i = 0; i < 60 * seconds; i++) {
      log.length = 0; sim.stepBoat(s, control, env, 1 / 60);
      for (const q of log) if (q.force > 50) struck.add(q.what + ':' + q.part);
      if ((s.x - PORT.cx - FROM[0]) * AX[0] + (s.y - PORT.cy - FROM[1]) * AX[1] > LONG) break;
    }
  } finally { sim.contact.trace(false); }
  return { struck: [...struck], along: (s.x - PORT.cx - FROM[0]) * AX[0] + (s.y - PORT.cy - FROM[1]) * AX[1] };
}

test('the land is cut along the road, and there is water under it', () => {
  const lands = sim.map.lands.filter(l => l.id === 'fyn' || l.id === 'faaborg-havnekvarter');
  assert.equal(lands.length, 2);
  for (const [x, y] of [[134, -13.5], [142.6, -15.1], [150.6, -16.7]]) {
    const h = sim.terrain.heightAt(PORT.cx + x, PORT.cy + y);
    assert.ok(h < -1, `${x}, ${y}: ground at ${h.toFixed(2)} m under the road`);
  }
});

test('the chart does not fill the harbour quarter as land up to its top edge', () => {
  // An open coast (chartCoast) is closed by the map along the top of the chart,
  // which hid the bay north west of the harbour.
  const quarter = sim.map.lands.find(l => l.id === 'faaborg-havnekvarter');
  assert.ok(!quarter.chartCoast);
});

test('a jetski, a RIB and a Mahogni go through under Kanalvej', () => {
  for (const id of ['jetski', 'rib', 'mahogni']) {
    const r = run(id);
    assert.deepEqual(r.struck.filter(k => k.startsWith('pier')), [], `${id} struck the bridge: ${r.struck}`);
    assert.ok(r.along > LONG - 1, `${id} came only ${r.along.toFixed(1)} of ${LONG.toFixed(1)} m`);
  }
});

test('a mast does not go under the road', () => {
  const r = run('dinghy');
  assert.ok(r.struck.some(k => k.endsWith(':mast')), `the dinghy struck ${r.struck}`);
  assert.ok(r.along < 16, `the dinghy came ${r.along.toFixed(1)} m`);
});

test('the road goes over the bridge for the car, gently', () => {
  const scope = {}; require('../assets/kanal')(scope);
  const K = scope.TackCanal, R = K.ROAD;
  let last = null, steepest = 0;
  for (let l = .25 - R.half; l < R.half; l += .5) {
    const h = K.road(R.o[0] + R.rx * l, R.o[1] + R.ry * l, 1.5);
    assert.ok(h != null, `no road ${l} m along`);
    if (last != null) steepest = Math.max(steepest, Math.abs(h - last) / .5);
    last = h;
  }
  assert.ok(steepest < .18, `the road climbs ${(100 * steepest).toFixed(0)} %`);
  // Over the middle of the water the underside clears a jetski and a RIB.
  assert.ok(K.road(R.o[0], R.o[1], 1.5) - R.thick > 2.3);
});
