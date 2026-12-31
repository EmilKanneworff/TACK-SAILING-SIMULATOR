'use strict';
// The lists that used to be written by hand in shared files now come from each
// boat's own data. The boats of that day must keep exactly what they had; a
// boat added since is only held to the rule at the bottom.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const sim = require('../assets/simulation/node').createSimulation();

const THEN = ['laser', 'dinghy', 'yacht', 'ac75', 'ac72', 'ferry', 'faaborg3', 'rib', 'jetski', 'mahogni', 'windsurfer',
  'skiff', '29er', 'gummi', 'longship', 'minijet', 'speedboat', 'racerkat', 'sportsfisker', 'wakeboard', 'optimist', '12metre', 'folkboat', 'hobie16'];
const then = list => list.filter(id => THEN.includes(id)).sort();
const read = file => fs.readFileSync(path.join(__dirname, '..', 'assets', file), 'utf8');

// The 12 Metre has had an engine since 31 Dec (the owner), and so her sliders.
test('the sliders are offered for the same boats', () => {
  assert.deepEqual(then(sim.powerboat.TUNABLE), ['12metre', 'rib', 'gummi', 'mahogni', 'speedboat', 'minijet', 'jetski', 'yacht', 'dinghy', 'ferry', 'faaborg3', 'sportsfisker', 'racerkat', 'wakeboard'].sort());
});

test('every boat gets the same jolt from her gears', () => {
  const G = .85, k = (dv, dw) => ({ dv: dv * G, dw: dw * G });
  const before = { rib: k(.14, .15), gummi: k(.20, .27), mahogni: k(.13, .14), racerkat: k(.10, .08), ferry: k(.04, .03), faaborg3: k(.04, .03),
    sportsfisker: k(.06, .05), wakeboard: k(.12, .12), yacht: k(.05, .06), dinghy: k(.07, .08), other: k(.13, .13) };
  const { KICKS } = sim.powerboat;
  for (const id of [...THEN, 'other']) assert.deepEqual(KICKS[id], before[id], id);
});

test('the same boats are heard with an outboard voice, here and on other players', () => {
  const scope = vm.createContext({});
  vm.runInContext(read('outboard-audio.js'), scope);
  assert.deepEqual(then(Object.keys(scope.TackOutboardAudio.VOICES)), ['rib', 'jetski', 'mahogni', 'gummi', 'minijet', 'speedboat', 'sportsfisker', 'racerkat', 'wakeboard'].sort());
  for (const file of ['sea-audio.js', 'others-audio.js']) assert.match(read(file), /if\(global\.TackOutboardAudio\?\.VOICES\[s\.boatId\]\)/, file);
});

// Each model file only declares things when it is loaded. The one that reads a
// boat's hull at once is given the boats.
const scope = vm.createContext({ SailingBoats: sim.profiles });
const scripts = [...read('../index.html').matchAll(/src="assets\/([\w-]+(?:-model|-detail)\.js)"/g)].map(m => m[1]);
for (const file of ['simulation/powerboat-lines.js', 'craft-kit.js', ...scripts.filter(f => f === 'minijet-model.js' || read(f).includes('TackBoatViews'))]) vm.runInContext(read(file), scope, { filename: file });
const views = scope.TackBoatViews;

test('every boat is drawn by the same model as before', () => {
  const before = { rib: 'TackRib', jetski: 'TackJetski', mahogni: 'TackMahogni', gummi: 'TackGummi', minijet: 'TackMinijet', speedboat: 'TackSpeedboat',
    sportsfisker: 'TackSportsfisker', racerkat: 'TackRacerkat', windsurfer: 'TackWindsurf', faaborg3: 'TackFaaborg3', wakeboard: 'TackWakeboard', ferry: 'TackFerry',
    optimist: 'TackOptimist', yacht: 'TackYacht', folkboat: 'TackFolkboat', '12metre': 'TackTolvMeter', skiff: 'TackSkiff', '29er': 'TackSkiff',
    hobie16: 'TackBeachcat', longship: 'TackLongship' };
  assert.deepEqual(then(Object.keys(views)), Object.keys(before).sort());
  for (const [id, name] of Object.entries(before)) assert.equal(views[id], scope[name], id);
  // motorCraft and the fittings read the same register.
  assert.ok(read('../index.html').includes('const motorCraft=m=>global.TackBoatViews?.[m.id]||global.TackFerry;'));
});

test('every boat has someone to draw her fittings', () => {
  const own = read('boat-details.js').match(/const BUILDERS=\{(.*)\};/)[1].split(',').map(pair => pair.split(':'));
  assert.deepEqual(own, [['laser', 'dinghy'], ['dinghy', 'racer'], ['ac75', 'foiler'], ['ac72', 'catamaran']]);
  for (const { id } of sim.profiles.ALL) assert.ok(own.some(([name]) => name === id) || views[id]?.fittings,
    `${id}: her model file does not put her in TackBoatViews`);
});
