'use strict';

// The host's browser sails the room in live-worker.js, with only the files that
// worker loads. Once boats feel each other's stern waves (wakes.js), the
// physics adds them with boat-water.js: without it the host's race stopped the
// first time a wake reached another boat, and everyone went back to the lobby.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ASSETS = path.join(__dirname, '..', 'assets');

function worker() {
  const posted = [], timers = [];
  const context = { console, performance, URL, atob, btoa, TextDecoder, structuredClone, Math, JSON,
    postMessage: m => posted.push(m), setInterval: f => timers.push(f), setTimeout: () => 0, clearTimeout() {}, clearInterval() {} };
  context.self = context; context.globalThis = context;
  context.self.location = { search: '', href: 'http://localhost/assets/live-worker.js' };
  context.importScripts = (...names) => {
    for (const name of names) vm.runInContext(fs.readFileSync(path.join(ASSETS, name), 'utf8'), context, { filename: name });
  };
  vm.createContext(context);
  context.importScripts('live-worker.js');
  return { context, posted, sim: () => vm.runInContext('sim', context), players: () => vm.runInContext('players', context) };
}

test('the host worker sails two boats through each other\'s stern waves', async () => {
  const w = worker();
  const env = { speed: 7, direction: 270, waveHeight: .4, chop: .3, gusts: 0 };
  await w.context.onmessage({ data: { action: 'start', run: 1, env, settings: { mode: 'free' },
    players: [{ id: 'a', name: 'A', boat: 'rib', slot: 0, connected: true }, { id: 'b', name: 'B', boat: 'laser', slot: 1, connected: true }] } });
  assert.deepEqual(w.posted.filter(m => m.type === 'authority-failed'), []);
  const sim = w.sim(), players = w.players(), [rib, laser] = ['a', 'b'].map(id => sim.boats.get(id));
  // The rib runs past the laser at 15 m/s, 8 m off her side, so her wake reaches it.
  const drive = () => Object.assign(rib, { vx: 15, vy: 0, omega: 0, theta: 0 });
  Object.assign(rib, { x: laser.x - 60, y: laser.y + 8 });
  let felt = false;
  for (let i = 0, now = 0; i < 60 * 10; i++, now += 1000 / 60) {
    drive();
    sim.step(players, now);
    if (sim.wakes?.reader(laser)) felt = true;
  }
  assert.ok(felt, 'the rib\'s wake reached the laser');
  for (const boat of [rib, laser]) for (const key of ['x', 'y', 'theta', 'vx', 'vy', 'heel'])
    assert.ok(Number.isFinite(boat[key]), boat.boatId + ' ' + key);
});
