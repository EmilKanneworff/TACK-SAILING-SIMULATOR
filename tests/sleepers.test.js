// Every boat of the game lies somewhere in the harbours, on every map.
const test = require('node:test');
const assert = require('node:assert/strict');

function harbours(map) {
  const scope = { URL, performance, location: { search: '?kort=' + map }, SailingSettings: require('../assets/settings') };
  const names = [...require('../assets/simulation/boat-modules').map(n => 'simulation/' + n), 'simulation/boats',
    ...map === 'oeresund' ? ['oeresund-data'] : [], 'regions', 'archipelago', 'sea-chart', 'region-apply', 'sea-depth-data', 'kanal', 'archipelago-relief', 'outer-map-data', 'outer-map',
    'simulation/slipway', 'simulation/town', 'simulation/terrain', 'coast-data', 'coast', 'sleepers'];
  for (const name of names) require('../assets/' + name)(scope);
  return scope;
}

for (const map of ['faaborg', 'oeresund']) test(map + ': at least one of every boat sleeps in a harbour, afloat and clear', () => {
  const { SeaChart, SailingBoats, SailingWorld, TackSleepers } = harbours(map);
  const lying = SeaChart.ports.map(port => [port, TackSleepers.of(port)]);
  const found = new Set(lying.flatMap(([, list]) => list.map(b => b.id)));
  assert.deepEqual(SailingBoats.ALL.map(c => c.id).filter(id => !found.has(id)), []);
  assert.ok(lying.filter(([, list]) => list.length).length >= 4, 'more harbours than one have boats');
  for (const [port, list] of lying) for (const b of list) {
    assert.ok([b.x, b.y, b.theta, b.length].every(Number.isFinite), b.id);
    assert.ok(SailingWorld.heightAt(b.x, b.y) < -.6, b.id + ' on land in ' + port.id);
    for (const other of list) if (other !== b) assert.ok(Math.hypot(b.x - other.x, b.y - other.y) > (b.beam + other.beam) / 2 - .4, b.id + ' and ' + other.id + ' in ' + port.id);
  }
});
