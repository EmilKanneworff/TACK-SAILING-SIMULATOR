// Every boat of the game lies somewhere in the harbours, on every map.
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

// The boats out on a timetable on this map.
const timedHere = (chart, lines) => lines.LINES.filter(l => l.legs && l.stops.every(id => chart.ports.some(p => p.id === id))).map(l => l.boat);

for (const map of ['faaborg', 'oeresund']) test(map + ': no boat out on a timetable lies asleep as well', () => {
  const { SeaChart, TackSleepers, TackFerryLines } = harbours(map);
  const asleep = new Set(SeaChart.ports.flatMap(port => TackSleepers.of(port).map(b => b.id)));
  const timed = timedHere(SeaChart, TackFerryLines);
  if (map === 'faaborg') assert.equal(timed.length, TackFerryLines.LINES.length);
  assert.deepEqual(timed.filter(id => asleep.has(id)), []);
});

// The host, the server and every window must lay the same boats in the same rows.
test('the timetable is read before the sleepers are laid, wherever they are laid', () => {
  for (const file of ['index.html', 'assets/live-worker.js', 'assets/simulation/node.js']) {
    const text = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', file), 'utf8');
    const lines = text.search(/(simulation\/|\.\/)ferry-lines/), sleepers = text.search(/sleepers(\.js|'\))/);
    assert.ok(lines >= 0 && sleepers > lines, file);
  }
});

for (const map of ['faaborg', 'oeresund']) test(map + ': at least one of every boat sleeps in a harbour, afloat and clear', () => {
  const { SeaChart, SailingBoats, SailingWorld, TackSleepers, TackFerryLines } = harbours(map);
  const timed = timedHere(SeaChart, TackFerryLines);
  const lying = SeaChart.ports.map(port => [port, TackSleepers.of(port)]);
  const found = new Set(lying.flatMap(([, list]) => list.map(b => b.id)));
  assert.deepEqual(SailingBoats.ALL.map(c => c.id).filter(id => !timed.includes(id) && !found.has(id)), []);
  assert.ok(lying.filter(([, list]) => list.length).length >= 4, 'more harbours than one have boats');
  for (const [port, list] of lying) for (const b of list) {
    assert.ok([b.x, b.y, b.theta, b.length].every(Number.isFinite), b.id);
    assert.ok(SailingWorld.heightAt(b.x, b.y) < -.6, b.id + ' on land in ' + port.id);
    for (const other of list) if (other !== b) assert.ok(Math.hypot(b.x - other.x, b.y - other.y) > (b.beam + other.beam) / 2 - .4, b.id + ' and ' + other.id + ' in ' + port.id);
  }
});

test('taking over a sleeper: her row goes, the boat left behind lies in it, and nothing lies double', () => {
  const scope = harbours('faaborg'), { SeaChart, TackSleepers, SailingBoats } = scope;
  const port = SeaChart.ports.find(p => TackSleepers.of(p).length > 5);
  for (const { id } of SailingBoats.ALL) {
    const list = TackSleepers.of(port), wanted = list.find(b => b.id === id);
    if (!wanted) continue;
    // The boat come in: of another kind, lying clear of everything.
    const left = { id: id === 'rib' ? 'laser' : 'rib', x: port.cx + 400, y: port.cy - 400, theta: 1 };
    const rows = port.boats.length, others = port.boats.filter(r => r !== wanted.row);
    assert.equal(TackSleepers.swap(port, wanted.row, left), true, id);
    const after = TackSleepers.of(port);
    assert.equal(port.boats.length, rows);
    assert.ok(!port.boats.includes(wanted.row), id + ' is gone');
    assert.deepEqual(port.boats.filter(r => others.includes(r)).length, others.length, 'the others stay');
    const now = after.find(b => Math.hypot(b.x - left.x, b.y - left.y) < 1e-6);
    assert.equal(now.id, left.id);
    assert.ok(Math.abs(now.theta - 1) < 1e-9);
    assert.equal(after.filter(b => Math.hypot(b.x - wanted.x, b.y - wanted.y) < .5).length, 0, 'nothing where she lay');
    // Put her back for the next one.
    TackSleepers.swap(port, now.row, { id, x: wanted.x, y: wanted.y, theta: wanted.theta });
  }
  assert.equal(TackSleepers.swap(port, [0, 0, 0, 4, 0], { id: 'rib', x: 0, y: 0, theta: 0 }), false);
});

// The whole game in one scope, so that what runs into boats sees the change.
function game() {
  const scope = { URL, performance, location: { search: '' }, SailingSettings: require('../assets/settings') };
  const names = [...require('../assets/simulation/boat-modules').map(n => 'simulation/' + n), 'simulation/boats', 'simulation/guests', 'archipelago', 'sea-chart',
    'sea-depth-data', 'kanal', 'archipelago-relief', 'outer-map-data', 'outer-map', 'simulation/slipway', 'simulation/town', 'simulation/pickup', 'simulation/tow',
    'simulation/terrain', 'shelter', 'water-depth', 'land-cover-data', 'land-cover', 'wind-field', ...['ferry', 'ferry-lines', 'ferry-azimuth', 'ignition', 'powerboat', 'jetski', 'windsurf-falls', 'windsurf', 'gear', 'tube', 'sail-cloth'].map(n => 'simulation/' + n),
    'coast-data', 'coast', 'sleepers', ...['contact', 'prop-wash', 'sea-spectrum', 'boat-water', 'physics', 'foils', 'recovery', 'weather'].map(n => 'simulation/' + n)];
  for (const name of names) { const install = require('../assets/' + name); if (typeof install === 'function') install(scope); }
  return { scope, ...require('../assets/simulation/runtime')(scope) };
}

test('each kind, taken over where she slept, lies held in a breeze, is solid where left, and casts off', () => {
  const { scope, createBoat, stepBoat } = game();
  const { TackSleepers, SailingGear, SailingContact, SeaChart } = scope;
  const port = SeaChart.ports.find(p => p.id === 'faaborg-havn');
  const env = { speed: 6, direction: 225, gusts: 0, waveHeight: 0, chop: 0, waves: 0, difficulty: 'easy' };
  const nudged = [];
  let left = { id: 'rib', x: port.cx - 90, y: port.cy + 60, theta: .7 };
  for (const { id } of TackSleepers.of(port)) {
    const wanted = TackSleepers.of(port).find(b => b.id === id);
    const near = () => SailingContact.shapesNear(wanted.x, wanted.y).filter(q => q.what === 'moored' && Math.hypot(q.x - wanted.x, q.y - wanted.y) < .12 * wanted.length).length;
    assert.ok(near(), id + ' is solid asleep');
    TackSleepers.swap(port, wanted.row, left);
    assert.equal(near(), 0, id + ': no ghost of her is left');
    assert.ok(SailingContact.shapesNear(left.x, left.y).some(q => q.what === 'moored' && Math.hypot(q.x - left.x, q.y - left.y) < 1 + .12 * scope.SailingBoats.get(left.id).length), left.id + ' left behind is solid');
    let s = createBoat(id, { x: wanted.x, y: wanted.y, theta: wanted.theta, vx: 0, vy: 0, sheet: 1 }, env);
    // A sailboard has no lines: she just lies there.
    if (!SailingGear.holdFast(s)) { assert.equal(id, 'windsurfer'); left = { id, x: wanted.x, y: wanted.y, theta: wanted.theta }; continue; }
    for (let i = 0; i < 60 * 30; i++) stepBoat(s, { steer: 0, sheet: 0, gear: { berth: true } }, env, 1 / 60);
    assert.ok(Number.isFinite(s.x + s.y + s.theta), id);
    assert.equal(s.gear.berth.phase, 'fast', id);
    assert.equal(s.gear.berth.lines.length, 4, id);
    const drift = Math.hypot(s.x - wanted.x, s.y - wanted.y);
    if (drift > Math.max(1, .06 * wanted.length)) nudged.push(id + ' ' + drift.toFixed(1));
    for (let i = 0; i < 60 * 6 && s.gear.berth; i++) stepBoat(s, { steer: 0, sheet: 0, gear: { berth: false } }, env, 1 / 60);
    assert.ok(!s.gear.berth, id + ' casts off');
    left = { id, x: wanted.x, y: wanted.y, theta: wanted.theta };
  }
  assert.deepEqual(nudged, []);
});
