'use strict';

// The boats are listed once, in boats.js, and the rest reads from there. What
// still has to be written by hand for a new boat is checked here, so it cannot
// be forgotten: her script, her choice in the menu and her picture.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { ids } = require('./boats.cjs');
const modules = require('../assets/simulation/boat-modules');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('every simulation file a boat brings is loaded in the page before boats.js', () => {
  const boats = html.indexOf('src="assets/simulation/boats.js"');
  assert.ok(boats > 0);
  for (const name of modules) {
    const at = html.indexOf(`src="assets/simulation/${name}.js"`);
    assert.ok(at > 0, `index.html has no script tag for assets/simulation/${name}.js`);
    assert.ok(at < boats, `assets/simulation/${name}.js must load before boats.js`);
  }
});

test('every boat can be chosen in the menu and has her picture', () => {
  for (const id of ids) {
    assert.ok(html.includes(`<option value="${id}">`), `${id} is missing in the boat list (#introBoat)`);
    assert.ok(html.includes(`data-boat="${id}"`), `${id} is missing in the boat picker (#boatPicker)`);
    assert.ok(fs.existsSync(path.join(root, 'assets', `model-${id}.webp`)), `assets/model-${id}.webp is missing`);
  }
});

// The menu and the picker are put in order of hull length when the page loads.
test('the boat lists are put in order of size, shortest first', () => {
  const boats = html.indexOf('src="assets/simulation/boats.js"'), order = html.indexOf('src="assets/boat-order.js"');
  assert.ok(order > boats, 'assets/boat-order.js must load after boats.js');
  const { createSimulation } = require('../assets/simulation/node');
  const register = createSimulation().profiles, length = id => register.get(id).length;
  // A page of two lists in the order they are written, which the script sorts.
  const list = () => ({ out: [], querySelectorAll: () => ids.map(id => ({ value: id, dataset: { boat: id } })), appendChild(el) { this.out.push(el.value); } });
  const menu = list(), picker = list();
  const before = globalThis.SailingBoats; globalThis.SailingBoats = register;
  try {
    require('../assets/boat-order.js').order({ getElementById: () => menu, querySelector: () => picker });
  } finally { globalThis.SailingBoats = before; }
  for (const out of [menu.out, picker.out]) {
    assert.equal(out.length, ids.length);
    for (let i = 1; i < out.length; i++) assert.ok(length(out[i - 1]) <= length(out[i]), `${out[i - 1]} comes before ${out[i]}`);
  }
});
