'use strict';

// The second map, Nivå Bugt to Helsingør: the same simulation with another
// coast. Harbours must lie by deep enough water and every boat must sail there.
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
const sim = createRuntime(scope), world = scope.SailingWorld, map = scope.ArchipelagoData, starts = scope.TackRegion.data.starts;

test('the map is the chosen one, with all its harbours', () => {
  assert.equal(scope.TackRegion.id, 'oeresund');
  assert.equal(map.version, 'oeresund-draft-2');
  for (const id of ['rungsted-havn', 'nivaa-havn', 'sletten-havn', 'humlebaek-havn', 'espergaerde-havn',
    'snekkersten-havn', 'helsingoer-nordhavn', 'helsingoer-havn', 'kronborg', 'baeckviken'])
    assert.ok(scope.SeaChart.ports.some(p => p.id === id), id);
  assert.ok(map.lands.some(l => l.id === 'ven'));
});

test('a boat can start off every harbour and at the open sound', () => {
  assert.ok(world.heightAt(map.spawn.x, map.spawn.y) < -4, 'spawn');
  for (const [name, p] of Object.entries(starts)) if (p) assert.ok(world.heightAt(p.x, p.y) < -3, name + ' ' + world.heightAt(p.x, p.y));
});

test('the true size harbours have water inside and land behind', () => {
  for (const port of scope.SeaChart.ports.filter(p => p.scale === 1)) {
    let wet = 0, dry = 0;
    for (let x = -port.radius; x <= port.radius; x += 12) for (let y = -port.radius; y <= port.radius; y += 12)
      world.heightAt(port.cx + x, port.cy + y) < -2 ? wet++ : dry++;
    assert.ok(wet > 50 && dry > 50, `${port.id} ${wet} wet, ${dry} dry`);
  }
});

test('every boat sails at the start without an invalid number', () => {
  const invalid = (v, d = 0) => typeof v === 'number' ? !Number.isFinite(v) : !!v && typeof v === 'object' && d < 5 && Object.values(v).some(x => invalid(x, d + 1));
  const env = { speed: 9, direction: 200, gusts: .2, waveHeight: .6, chop: .2, shelter: true, difficulty: 'easy' };
  for (const id of new Set(sim.profiles.ALL.map(c => c.id))) {
    const s = sim.createBoat(id, { ...map.spawn, theta: 0, vx: 0, vy: 0 }, env);
    for (let i = 0; i < Math.round(3 / sim.fixedDt); i++)
      sim.stepBoat(s, { steer: .3, trim: 0, sheetTarget: .5, crewPose: 2, motor: { throttle: 1 } }, env, sim.fixedDt);
    assert.equal(invalid(s), false, id);
  }
});

// A flood from the open water off each harbour must reach its middle with room
// for a boat: no mole across the mouth and no yachts moored in it.
test('a boat can get from the sea into the middle of every Danish harbour', () => {
  const step = 2.5;
  for (const id of ['rungsted-havn', 'nivaa-havn', 'sletten-havn', 'humlebaek-havn', 'espergaerde-havn',
    'snekkersten-havn', 'helsingoer-nordhavn', 'helsingoer-havn']) {
    const port = scope.SeaChart.ports.find(p => p.id === id), n = Math.ceil((port.radius + 180) / step);
    const free = (i, j) => Math.abs(i) <= n && Math.abs(j) <= n &&
      world.heightAt(port.cx + i * step, port.cy + j * step) < -.8 && world.dockClear(port.cx + i * step, port.cy + j * step, 1.8);
    const seen = new Set(), queue = [];
    const visit = (i, j) => { const k = i + ':' + j; if (!seen.has(k) && free(i, j)) { seen.add(k); queue.push([i, j]); } };
    for (let a = 0; a < 360; a++) visit(Math.round(Math.cos(a) * (port.radius + 100) / step), Math.round(Math.sin(a) * (port.radius + 100) / step));
    let near = Infinity;
    while (queue.length) {
      const [i, j] = queue.pop();
      near = Math.min(near, Math.hypot(i, j) * step);
      for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) visit(i + u, j + v);
    }
    assert.ok(near < 8, `${id}: nearest ${near.toFixed(0)} m from the middle`);
  }
});

test('the canal through Oceanhamnen is water, and no boat begins ashore on this map', () => {
  const { origin, metresPerDegree: m } = scope.TackRegion.world;
  const at = (lat, lon) => map.fromMetric((lon - origin.lon) * m.east, (lat - origin.lat) * m.north);
  const canal = at(56.04087, 12.69233);
  assert.ok(world.heightAt(canal.x, canal.y) < 0, 'canal ' + world.heightAt(canal.x, canal.y));
  // launch.js is a page script: it reads the page's names when asked.
  Object.assign(globalThis, { SailingTow: scope.SailingTow, TackRegion: scope.TackRegion });
  require('../assets/launch');
  assert.equal(globalThis.TackLaunch.has('rib'), false);
});
