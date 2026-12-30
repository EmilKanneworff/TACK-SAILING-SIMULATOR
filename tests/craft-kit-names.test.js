'use strict';
// Every shape helper in craft-kit.js has its own name. A second helper with a
// name already taken would silently replace the first for every boat using it.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

test('no helper in craft-kit.js is defined twice', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'assets', 'craft-kit.js'), 'utf8');
  const names = [];
  const kit = source.match(/global\.TackCraftKit=\{([^}]*)\}/);
  assert.ok(kit, 'the kit is exported as one object');
  names.push(...kit[1].split(',').map(n => n.trim()).filter(Boolean));
  for (const m of source.matchAll(/\b(?:kit_|kitOf|global\.TackCraftKit)\.([A-Za-z_$][\w$]*)\s*=/g)) names.push(m[1]);
  const twice = names.filter((n, i) => names.indexOf(n) !== i);
  assert.deepEqual(twice, [], `defined twice: ${twice.join(', ')}`);
});
