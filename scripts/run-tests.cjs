'use strict';
// Finds the test files, so a new test needs no line in package.json.
//   node scripts/run-tests.cjs node [args]     every tests/*.test.js without Playwright
//   node scripts/run-tests.cjs browser [args]  every Playwright file but the long runs
//   node scripts/run-tests.cjs long [args]     only the long browser runs
//   node scripts/run-tests.cjs <kind> --list   only print the files
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'tests');

// Node tests left out of `npm test`, by name, with the reason.
const NODE_APART = {};

const files = fs.readdirSync(dir).filter(name => name.endsWith('.test.js')).sort();
const usesBrowser = name => /@playwright\/test/.test(fs.readFileSync(path.join(dir, name), 'utf8'));

// Long browser runs left out of `npm run test:browser`. Each has its own
// test:* script (test:sails, test:physics, ...), run one worker at a time.
const BROWSER_APART = [
  'archipelago', 'first-seconds', 'foil-respons', 'gear-browser', 'gennaker-side', 'long-sea',
  'manoeuvres', 'physical-course', 'physical-model', 'physics-consistency', 'physics-voyages',
  'racer27', 'sailing-ui-balance', 'sailing', 'shared-courses', 'six-rigs', 'surf', 'turbaad-sejl',
].map(name => name + '.test.js');

function pick(kind) {
  if (kind === 'node') return files.filter(name => !usesBrowser(name) && !NODE_APART[name]);
  if (kind === 'browser') return files.filter(name => usesBrowser(name) && !BROWSER_APART.includes(name));
  if (kind === 'long') return files.filter(name => BROWSER_APART.includes(name));
  throw Error('Unknown kind: ' + kind + ' (node, browser or long)');
}

if (require.main === module) {
  const [kind, ...rest] = process.argv.slice(2);
  const chosen = pick(kind).map(name => 'tests/' + name);
  if (rest.includes('--list')) {
    console.log(chosen.join('\n'));
    process.exit(0);
  }
  const run = kind === 'node'
    ? [process.execPath, ['--test', ...chosen, ...rest]]
    : [process.platform === 'win32' ? 'npx.cmd' : 'npx', ['playwright', 'test', ...chosen, '--workers=1', '--reporter=line', ...rest]];
  const result = spawnSync(run[0], run[1], { cwd: root, stdio: 'inherit' });
  process.exit(result.status ?? 1);
}

module.exports = { pick, NODE_APART, BROWSER_APART };
