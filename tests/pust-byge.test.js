'use strict';

// Wind that can be seen coming: the warning before a puff or a squall, and the squall.
// All of it must lie in the same wind the boats feel, for every boat, and be
// the same for everyone who shares the weather, the seed and the clock.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ALL, ids } = require('./boats.cjs');
const { Coach, sails, TEXT } = require('../assets/gust-coach');
const { createSimulation } = require('../assets/simulation/node');

const scope = { performance, TackFieldSamplers: {}, SailingSettings: require('../assets/settings') };
for (const name of ['../assets/archipelago', '../assets/sea-chart', '../assets/sea-depth-data', '../assets/kanal', '../assets/archipelago-relief',
  '../assets/outer-map-data', '../assets/outer-map', '../assets/simulation/slipway', '../assets/simulation/town', '../assets/simulation/terrain',
  '../assets/land-cover-data', '../assets/land-cover', '../assets/wind-field']) require(name)(scope);
const wind = scope.SailingWind;

const fair = { speed: 7, direction: 270, gusts: .2, clouds: .18, rain: 0, shelter: false, windSeed: 2647 };
const heavy = { ...fair, gusts: 0, clouds: 1, rain: .9 };
const AT = [0, -2400];
const over = (env, seconds = 300, step = .5) => Array.from({ length: seconds / step }, (_, i) => wind.at(...AT, i * step, env));

test('no squall comes under a fair sky, and the wind is what it was', () => {
  assert.equal(wind.squallStrength(fair), 0);
  assert.equal(wind.squallStrength({ ...heavy, rain: 0 }), 0);
  assert.ok(over({ ...fair, gusts: 0 }).every(w => w.speed === 7 && w.direction === 270 && w.squall === 0));
});

test('under a heavy sky a squall arrives: the wind strengthens and veers, and then dies down again', () => {
  const seen = over(heavy), peak = Math.max(...seen.map(w => w.speed)), top = seen.find(w => w.speed === peak);
  assert.ok(peak > 9.5 && peak < 11.2, `peak ${peak}`);
  assert.ok(top.direction > 288 && top.direction <= 295, `veered to ${top.direction}`);
  assert.ok(seen.some(w => w.speed === 7 && w.direction === 270), 'calm between the squalls');
  for (let i = 1; i < seen.length; i++) assert.ok(Math.abs(seen[i].speed - seen[i - 1].speed) < .6, 'no jump');
});

test('the front that is told of is the one that arrives, when it was said to', () => {
  const ahead = wind.squallAhead(...AT, 20, heavy);
  const t = 20 + (ahead.distance > 0 ? ahead.seconds : ahead.seconds + wind.SQUALL.spacing / (7 * .84));
  assert.ok(wind.at(...AT, t - 1, heavy).squall < .01);
  assert.ok(wind.at(...AT, t + wind.SQUALL.edge / (7 * .84) + 1, heavy).squall > .6);
});

test('the warning comes before the squall, once', () => {
  const coach = new Coach(wind), boat = { x: AT[0], y: AT[1], vx: 0, vy: 0, time: 0 }, told = [];
  let struck = null;
  for (let t = 0; t < 200; t += .5) {
    const message = coach.watch({ ...boat, time: t }, heavy, wind.at);
    if (message) told.push([t, message]);
    if (struck === null && wind.at(boat.x, boat.y, t, heavy).speed > 7 * 1.2) struck = t;
  }
  assert.equal(told[0]?.[1], TEXT.byge);
  assert.equal(told.filter(([, m]) => m === TEXT.byge).length, 1);
  assert.ok(told[0][0] < struck, `told at ${told[0][0]}, struck at ${struck}`);
});

test('a puff that is told of reaches the boat within ten seconds', () => {
  const env = { ...fair, gusts: .5 }, coach = new Coach(wind), here = t => wind.at(...AT, t, env).speed;
  let told = 0;
  for (let t = 0; t < 1200; t += .5) {
    if (coach.watch({ x: AT[0], y: AT[1], vx: 0, vy: 0, time: t }, env, wind.at) !== TEXT.pust) continue;
    told++;
    const now = here(t), ahead = Math.max(...Array.from({ length: 21 }, (_, i) => here(t + i * .5)));
    assert.ok(ahead > now * 1.16, `told at ${t}: ${now.toFixed(2)} now, at most ${ahead.toFixed(2)} in 10 s`);
  }
  assert.ok(told > 0);
});

test('ordinary puffs are told now and then, not all the time, and never without gusts', () => {
  const count = gusts => {
    const coach = new Coach(wind);
    let told = 0;
    for (let t = 0; t < 1200; t += .5) if (coach.watch({ x: AT[0], y: AT[1], vx: 0, vy: 0, time: t }, { ...fair, gusts }, wind.at)) told++;
    return told;
  };
  assert.equal(count(0), 0);
  for (const gusts of [.2, .5]) assert.ok(count(gusts) >= 2 && count(gusts) <= 26, `${count(gusts)} in 20 minutes at ${gusts}`);
});

test('only boats with a sail up are coached, and there is no button to send a puff', () => {
  assert.equal(Coach.prototype.send, undefined);
  assert.equal(wind.sendPuff, undefined);
  for (const m of ALL) assert.equal(sails(m), m.kind !== 'motor' || !!m.sailboard, m.id);
});

test('every boat feels a squall in the wind the physics gives it', () => {
  const sim = createSimulation(), P = sim.physics, env = { ...heavy, difficulty: 'easy', waveHeight: 0, chop: 0, autoRecovery: false, direction: 270 };
  const time = Array.from({ length: 600 }, (_, i) => i * .5).find(t => P.windAt(0, -16000, t, env).squall > .6);
  assert.ok(time !== undefined);
  for (const id of ids) {
    const strong = sim.createBoat(id, { x: 0, y: -16000, theta: 0, vx: 0, vy: 0, time }, env);
    assert.ok(P.windForState(strong, env).tws > P.windForState(strong, { ...env, rain: 0 }).tws * 1.25, id);
  }
});
