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
  assert.ok(lying.filter(([, list]) => list.length).length >= 6, 'the boats are spread over the harbours');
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

const inside = (path, x, y) => path.reduce((is, [a, b], i) => { const [p, q] = path[(i || path.length) - 1]; return (b > y) !== (q > y) && x < (p - a) * (y - b) / (q - b) + a ? !is : is; }, false);

// On the planks of a jetty or mole itself: the walls of the moored boats do not count.
const onJetty = (port, x, y) => (port.docks || []).some(([, stone, path, width = stone ? 1.45 : .85]) => path.some(([p, q], i) => {
  if (!i) return false;
  const [a, b] = path[i - 1], dx = p - a, dy = q - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a - t * dx, y - b - t * dy) < (stone ? .65 : width / 2);
}));

// One can walk to every sleeper and step aboard, and she has water under her keel.
for (const map of ['faaborg', 'oeresund']) test(map + ': every sleeper floats clear of the bottom and can be boarded on foot', () => {
  const scope = harbours(map), { SeaChart, SailingBoats, SailingWorld, TackSleepers } = scope;
  const Walk = require('../assets/walk');
  const walk = Walk.rules({ town: scope.SailingTown, slip: scope.SailingSlipway, world: SailingWorld, ports: SeaChart.ports, villages: [] });
  const bad = [];
  for (const port of SeaChart.ports) for (const b of TackSleepers.of(port)) {
    const model = SailingBoats.get(b.id), hull = Walk.hullOf({ boatId: b.id, x: b.x, y: b.y, theta: b.theta }, model), reach = b.length / 2 + 3;
    let found = false;
    for (let x = b.x - reach; x <= b.x + reach && !found; x += .5) for (let y = b.y - reach; y <= b.y + reach && !found; y += .5)
      found = Walk.canBoard(hull, x, y) && walk.stand(x, y) !== null;
    if (!found) bad.push(b.id + ' cannot be reached in ' + port.id);
    if (!(SailingWorld.heightAt(b.x, b.y) < -model.hullDepth)) bad.push(b.id + ' is aground in ' + port.id);
    // A long or deep one is laid alongside, clear of every jetty and platform.
    if (model.length > 12) for (let u = -.45; u <= .45; u += .5 / model.length) for (let v = -1; v <= 1; v += 1 / model.beam) {
      // Narrowing to the bow, as her hull does.
      const w = v * model.beam / 2 * Math.min(1, (.5 - u) / .35), c = Math.cos(b.theta), s = Math.sin(b.theta);
      const x = b.x + c * u * model.length - s * w, y = b.y + s * u * model.length + c * w;
      const planked = (port.docks || []).some(([, , path, , closed]) => closed && inside(path, x, y));
      if ((planked || onJetty(port, x, y)) && !bad.includes(b.id + ' lies in a jetty in ' + port.id)) bad.push(b.id + ' lies in a jetty in ' + port.id);
    }
  }
  assert.deepEqual(bad, []);
});

// A long one laid alongside has water round her: none lies in a knot with others.
for (const map of ['faaborg', 'oeresund']) test(map + ': the long boats are not crowded', () => {
  const { SeaChart, SailingBoats, TackSleepers } = harbours(map), tight = [];
  const along = b => [-.5, -.25, 0, .25, .5].map(k => [b.x + Math.cos(b.theta) * b.length * k, b.y + Math.sin(b.theta) * b.length * k]);
  for (const port of SeaChart.ports) {
    const list = TackSleepers.of(port).filter(b => b.length > 12);
    for (const a of list) for (const b of list) if (a.id < b.id) {
      const gap = Math.min(...along(a).flatMap(([x, y]) => along(b).map(([u, v]) => Math.hypot(x - u, y - v)))) - (SailingBoats.get(a.id).beam + SailingBoats.get(b.id).beam) / 2;
      if (gap < 8) tight.push(a.id + ' and ' + b.id + ' in ' + port.id + ' ' + gap.toFixed(1));
    }
  }
  assert.deepEqual(tight, []);
});

// The host of a room and its guests count the same rows: the lot is fixed.
test('two loads lay the same boats in the same places, and no more than a few to a harbour', () => {
  const lay = map => { const { SeaChart, TackSleepers } = harbours(map); return SeaChart.ports.map(p => TackSleepers.of(p).map(b => b.row)); };
  const random = Math.random;
  Math.random = () => assert.fail('the places are not drawn by Math.random');
  try {
    assert.deepEqual(lay('faaborg'), lay('faaborg'));
    assert.ok(lay('faaborg').flat().length <= 39);
    // The harbour one starts in keeps the most of them; no other holds more than six.
    const [home, ...others] = lay('faaborg').map(l => l.length).sort((a, b) => b - a);
    assert.ok(home >= 20 && others.every(n => n <= 6), home + ' ' + others);
    assert.ok(lay('oeresund').flat().length <= 100);
  } finally { Math.random = random; }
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
  const env = { speed: 6, direction: 225, gusts: 0, waveHeight: 0, chop: 0, waves: 0, difficulty: 'easy' };
  const nudged = [];
  const home = SeaChart.ports.find(p => p.id === 'faaborg-havn');
  let left = { id: 'rib', x: home.cx - 90, y: home.cy + 60, theta: .7 };
  // One of every kind that lies asleep, wherever the lot has put her.
  const one = new Map(SeaChart.ports.flatMap(port => TackSleepers.of(port).map(b => [b.id, port])));
  for (const [id, port] of one) {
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
    // Between piles and a jetty the lines draw her a little into the middle.
    if (drift > Math.max(1.5, .06 * wanted.length)) nudged.push(id + ' ' + drift.toFixed(1));
    for (let i = 0; i < 60 * 6 && s.gear.berth; i++) stepBoat(s, { steer: 0, sheet: 0, gear: { berth: false } }, env, 1 / 60);
    assert.ok(!s.gear.berth, id + ' casts off');
    left = { id, x: wanted.x, y: wanted.y, theta: wanted.theta };
  }
  assert.deepEqual(nudged, []);
});
