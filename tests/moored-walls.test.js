// A moored boat is a wall as long as the boat that lies there, and no longer:
// the small boats of the harbours give their places to boats of the game
// (sleepers.js), and a wall kept from the old list stopped a boat in open water.
const test = require('node:test');
const assert = require('node:assert/strict');

function harbours(map) {
  const scope = { URL, performance, location: { search: '?kort=' + map }, SailingSettings: require('../assets/settings') };
  const names = [...require('../assets/simulation/boat-modules').map(n => 'simulation/' + n), 'simulation/boats',
    ...map === 'oeresund' ? ['oeresund-data'] : [], 'regions', 'archipelago', 'sea-chart', 'region-apply', 'sea-depth-data', 'kanal', 'archipelago-relief', 'outer-map-data', 'outer-map',
    'simulation/slipway', 'simulation/town', 'simulation/terrain', 'simulation/ferry', 'simulation/ferry-lines', 'coast-data', 'coast', 'sleepers'];
  for (const name of names) { const install = require('../assets/' + name); if (typeof install === 'function') install(scope); }
  return scope;
}
// Water a little beyond her bow and her stern: is a wall there?
const ends = (W, b, beyond) => [-1, 1].map(side => {
  const d = b.length / 2 + beyond, x = b.x + Math.cos(b.theta) * d * side, y = b.y + Math.sin(b.theta) * d * side;
  return W.heightAt(x, y) < -.5 && !W.dockClear(x, y, .05);
});

for (const map of ['faaborg', 'oeresund']) test(map + ': no boat asleep has a wall past both her ends', () => {
  const { SeaChart, SailingWorld, TackSleepers } = harbours(map);
  const walled = SeaChart.ports.flatMap(port => TackSleepers.of(port).filter(b => ends(SailingWorld, b, 1.5).every(Boolean)).map(b => port.id + ' ' + b.id));
  assert.deepEqual(walled, []);
});

test('a boat taken from her berth takes her wall with her', () => {
  const { SeaChart, SailingWorld: W, TackSleepers } = harbours('faaborg');
  const port = SeaChart.ports.find(p => TackSleepers.of(p).some(b => b.id === 'laser'));
  const b = TackSleepers.of(port).find(b => b.id === 'laser');
  assert.equal(W.dockClear(b.x, b.y, .05), false, 'she is a wall where she lies');
  // She sails off; the boat the player left lies far out in the harbour.
  const out = TackSleepers.of(port).reduce((a, c) => Math.hypot(c.x - b.x, c.y - b.y) > Math.hypot(a.x - b.x, a.y - b.y) ? c : a, b);
  assert.ok(TackSleepers.swap(port, b.row, { id: 'optimist', x: out.x + 40, y: out.y + 40, theta: 0 }));
  assert.equal(W.dockClear(b.x, b.y, .05), true, 'her berth is open water again');
});
