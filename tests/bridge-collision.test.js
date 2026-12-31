'use strict';
// The bridges of a map's data: a low one stops the mast and the hull, a high one
// lets a motorboat through, and a pier stops whoever runs into it.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const createRuntime = require('../assets/simulation/runtime');

const scope = { performance, TackFieldSamplers: {}, SailingSettings: require('../assets/settings'),
  location: { search: '?kort=oeresund' } };
for (const name of [...require('../assets/simulation/boat-modules').map(name => 'simulation/' + name), 'simulation/boats',
  'simulation/guests', 'oeresund-data', 'regions', 'archipelago', 'sea-chart', 'sea-depth-data', 'region-apply', 'kanal',
  'archipelago-relief', 'outer-map-data', 'outer-map', ...['slipway', 'town', 'pickup', 'tow', 'terrain'].map(n => 'simulation/' + n),
  'shelter', 'water-depth', 'land-cover-data', 'land-cover', 'wind-field',
  ...['ferry', 'ferry-azimuth', 'ignition', 'powerboat', 'jetski', 'windsurf-falls', 'windsurf', 'gear', 'tube', 'sail-cloth',
    'contact', 'prop-wash', 'sea-spectrum', 'boat-water', 'physics', 'foils', 'recovery', 'weather', 'course'].map(n => 'simulation/' + n)])
  require('../assets/' + name)(scope);
const sim = createRuntime(scope), open = scope.TackRegion.data.starts.open;
// The bridges of the map as they are, before the two made for this test are added.
const real = scope.SeaChart.ports.flatMap(p => (p.bridges || []).map(b => ({ port: p, b })));
// A low and a high bridge, 60 m long east to west, in the middle of the Sound.
const LOW = { x: open.x, y: open.y, top: 1.35 }, HIGH = { x: open.x + 500, y: open.y, top: 3.4 };
for (const q of [LOW, HIGH]) scope.SeaChart.ports.push({ id: 'test-bridge', cx: q.x, cy: q.y, x: q.x, y: q.y, scale: 1, radius: 60, deck: 1.4,
  docks: [], boats: [], piles: [], beacons: [], bridges: [[4, q.top, -30, 0, 30, 0]] });

// Sent north at the bridge at 2 m/s from 14 m south of it, `off` metres along it.
function run(id, bridge, off = 0) {
  const env = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'hard', boatId: id };
  const s = sim.createBoat(id, { x: bridge.x + off, y: bridge.y - 14, theta: Math.PI / 2, vx: 0, vy: 2 }, env);
  const axis = sim.physics.axes(s.theta);
  assert.ok(axis.fy > .99, 'she heads north');
  const control = { difficulty: 'hard', steer: 0, trim: 0, sheetTarget: 0, crewPose: 1, rig: { mainDown: true, jibDown: true }, motor: { throttle: 0 } };
  const log = scope.SailingContact.trace(true), struck = new Set();
  let north = s.y;
  try {
    for (let i = 0; i < 60 * 14; i++) {
      // Held at 2 m/s until she is past, as by a steady push.
      if (!struck.size && s.y < bridge.y + 14) { s.vx = 0; s.vy = 2; }
      log.length = 0; sim.stepBoat(s, control, env, 1 / 60);
      for (const q of log) if (q.what === 'pier' && q.force > 50) struck.add(q.part);
      north = Math.max(north, s.y);
    }
  } finally { scope.SailingContact.trace(false); }
  return { struck: [...struck], past: north - bridge.y, finite: [s.x, s.y, s.heave, s.heel, s.pitch].every(v => Number.isFinite(v || 0)) };
}

test('a mast does not pass under a high bridge', () => {
  const r = run('dinghy', HIGH);
  assert.ok(r.struck.includes('mast'), `struck ${r.struck}`);
  assert.ok(r.past < 0 && r.finite, `came ${r.past.toFixed(1)} m past the middle`);
});

test('a low bridge stops a sailing boat by her hull, or by her rig where the hull goes under', () => {
  // The cruiser stands higher out of the water than the metre of room, the
  // dinghy's deck does not.
  for (const [id, part] of [['yacht', 'hull'], ['dinghy', 'boom']]) {
    const r = run(id, LOW);
    assert.ok(r.struck.includes(part), `${id} struck ${r.struck}`);
    assert.ok(r.past < 0 && r.finite, `${id} came ${r.past.toFixed(1)} m past the middle`);
  }
});

test('a motorboat passes under a high bridge where there is room', () => {
  for (const id of ['rib', 'gummi', 'speedboat']) {
    const r = run(id, HIGH);
    assert.deepEqual(r.struck, [], `${id} struck with ${r.struck}`);
    assert.ok(r.past > 8, `${id} came ${r.past.toFixed(1)} m past`);
  }
});

test('a motorboat that is too tall does not', () => {
  for (const [id, bridge] of [['ferry', HIGH], ['rib', LOW]]) {
    const r = run(id, bridge);
    assert.ok(r.struck.length, `${id} struck nothing`);
    assert.ok(r.past < 0 && r.finite, `${id} came ${r.past.toFixed(1)} m past the middle`);
  }
});

test('a pier stops a boat that goes under the deck beside it', () => {
  const r = run('rib', HIGH, 30);
  assert.ok(r.struck.includes('hull'), `struck ${r.struck}`);
  assert.ok(r.past < 0 && r.finite, `came ${r.past.toFixed(1)} m past the middle`);
});

test('every bridge on the map is hard where it is drawn, with its own room under it', () => {
  assert.ok(real.length >= 10, `${real.length} bridges`);
  for (const { port, b: [, top, ...line] } of real) {
    const x = port.cx + (line[0] + line[2]) / 2, y = port.cy + (line[1] + line[3]) / 2;
    assert.ok(scope.SailingContact.solidAt(x, y, top - .1), `${port.id} ${x}, ${y}: one sails through the deck`);
    assert.ok(scope.SailingContact.solidAt(port.cx + line[0], port.cy + line[1], 0), `${port.id}: no pier`);
  }
  const low = real.filter(q => q.port.id === 'helsingborg-norra');
  assert.ok(low.length && low.every(q => q.b[1] === 1.35), 'Kvickbron has the clearance of 1 m that the map data gives');
});
