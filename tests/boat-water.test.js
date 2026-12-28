'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const sim = require('../assets/simulation/node').createSimulation();

const { BoatWater, STEP } = sim.boatWater;
const calm = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
const dt = sim.fixedDt, KNOT = .514444, G = 9.81;
const boat = (id, at = {}) => sim.createBoat(id, { x: 0, y: -13000, theta: 0, vx: 0, vy: 0, ...at }, calm);
const step = (s, water, throttle = 0) => sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, helmHold: true, difficulty: 'easy', motor: { throttle } },
  water ? { ...calm, boatWater: water } : calm, dt);

// A field alone, centred on the origin.
function field(depth = null) {
  const water = new BoatWater({ depth });
  water.centre(0, 0);
  return water;
}
const run = (water, seconds) => { for (let i = 0; i < Math.round(seconds / STEP); i++) water.run(water.own, STEP); };
// A packet of waves of one length that runs toward +x.
function packet(water, length, centre, width = 10, depth = 60) {
  const f = water.own, n = water.size, k = 2 * Math.PI / length, omega = Math.sqrt(G * k * Math.tanh(k * depth));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const at = (i + water.i0) * water.cell, y = (j + water.j0) * water.cell;
    const shape = (x2) => .1 * Math.exp(-(((x2 - centre) / width) ** 2) - ((y / 30) ** 2)) * Math.cos(k * (x2 - centre));
    f.eta[j * n + i] = shape(at);
    f.old[j * n + i] = .1 * Math.exp(-(((at + omega / k * STEP / 2 - centre) / width) ** 2) - ((y / 30) ** 2)) * Math.cos(k * (at - centre) + omega * STEP);
  }
  f.live = [0, 0, n - 1, n - 1];
}
const line = water => Array.from({ length: water.size }, (_, i) => water.own.eta[64 * water.size + i]);
const crestNear = (values, water, x) => {
  let best = null;
  for (let i = 1; i < values.length - 1; i++) {
    const at = (i + water.i0) * water.cell;
    if (Math.abs(at - x) < 2 && (best === null || values[i] > values[best])) best = i;
  }
  const a = values[best - 1], b = values[best], c = values[best + 1];
  return (best + water.i0 + .5 * (a - c) / (a - 2 * b + c)) * water.cell;
};

test('a wave of 4 m runs about 2.5 m/s and its energy half as fast', () => {
  const water = field();
  packet(water, 4, -15, 8);
  let at = -15, t = 0;
  while (t < 4 - 1e-9) { run(water, .2); t += .2; at = crestNear(line(water), water, at + .5); }
  const speed = (at + 15) / t;
  assert.ok(Math.abs(speed - 2.5) < .2, 'phase speed ' + speed);
  const values = line(water);
  let sum = 0, weight = 0;
  values.forEach((h, i) => { sum += h * h * (i + water.i0) * water.cell; weight += h * h; });
  const group = (sum / weight + 15) / t;
  assert.ok(Math.abs(group - 1.25) < .3, 'group speed ' + group);
});

test('a long wave outruns a short one, and a shoal slows it', () => {
  const speed = (length, depth = 60) => {
    const water = field(() => depth);
    packet(water, length, -10, 9, depth);
    let at = -10, t = 0;
    while (t < 2 - 1e-9) { run(water, .2); t += .2; at = crestNear(line(water), water, at + Math.sqrt(G * length / 6.28) * .2); }
    return (at + 10) / t;
  };
  const short = speed(4), long = speed(10), shoal = speed(10, 1.4);
  assert.ok(long > short * 1.4, `${long} ${short}`);
  assert.ok(shoal < long * .92, `${shoal} ${long}`);
});

test('a lowered box displaces its mass of water and sends out rings', () => {
  const water = field(), mass = 1000, volume = mass / 1025;
  water.stamp(water.own, { x: 0, y: 0, theta: 0, length: 3, beam: 2, volume });
  const pressed = water.own.press.reduce((a, b) => a + b, 0) * water.cell ** 2;
  assert.ok(Math.abs(pressed - .75 * volume) < .01 * volume, 'pressed volume ' + pressed);
  assert.equal(water.heightAt(12, 0), 0);
  run(water, 4);
  assert.ok(Math.abs(water.sample(water.own.eta, 12, 0)) > .001, 'a ring has reached 12 m');
  run(water, 40);
  // At rest the hollow under it is the box's own draught, and the rest is flat.
  assert.ok(Math.abs(water.heightAt(0, 0)) < .02, 'rest under the box ' + water.heightAt(0, 0));
});

test('a quay sends the wave back and a beach does not', () => {
  const back = depth => {
    const water = field(depth);
    packet(water, 6, -5, 6);
    run(water, 20);
    let most = 0;
    for (let x = -2; x < 11; x += .75) most = Math.max(most, Math.abs(water.sample(water.own.eta, x, 0)));
    return most;
  };
  const open = back(null), quay = back(x => x > 12 ? 0 : 4), beach = back(x => x > 12 ? 0 : x > -2 ? (12 - x) / 14 : 4);
  assert.ok(quay > 1.6 * open && quay > .02, `quay ${quay} open ${open}`);
  assert.ok(beach < quay * .4, `beach ${beach} quay ${quay}`);
});

test('calm water with no boat under way stays as it was', () => {
  const water = new BoatWater(), a = boat('rib'), b = boat('rib');
  for (let i = 0; i < 6 / dt; i++) { step(a, water); step(b, null); }
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < .05, 'she does not drift');
  assert.ok(Math.abs(a.heave - b.heave) < .01 && Math.abs(a.pitch - b.pitch) < .004, 'and lies on her marks');
  assert.ok(Math.abs(water.heightAt(25, -13000)) < .003);
});

// Brought to `knots`, and then the throttle is shut, at once or over some seconds.
function stopping(knots, { water, gentle = 0, seconds = 12 }) {
  const s = boat('rib', { vx: knots * KNOT }), field = water ? new BoatWater() : null;
  let lever = sim.powerboat.leverFor(sim.profiles.get('rib'), knots > 8 ? 2400 : 1300);
  for (let i = 0; i < 18 / dt; i++) {
    lever = Math.max(.02, Math.min(1, lever + (knots - Math.hypot(s.vx, s.vy) / KNOT) * dt * .02));
    step(s, field, lever);
  }
  const from = s.x, log = [];
  for (let i = 1; i <= seconds / dt; i++) {
    step(s, field, gentle ? Math.max(0, lever * (1 - i * dt / gentle)) : 0);
    log.push({ v: Math.hypot(s.vx, s.vy), x: s.x - from, pitch: s.pitch, heave: s.heave, wave: field?.feel(s.x - 4.5, s.y, true)?.height ?? 0 });
  }
  return log;
}

test('after a hard stop her own wake catches up, presses her bow down and pushes her on', () => {
  const still = stopping(10, { water: false }), wet = stopping(10, { water: true });
  let dip = 0, lift = 0;
  wet.forEach((p, i) => { dip = Math.max(dip, still[i].pitch - p.pitch); lift = Math.max(lift, p.wave); });
  assert.ok(lift > .03, 'the wave under the stern ' + lift);
  assert.ok(dip * 180 / Math.PI > .5, 'bow down by ' + dip * 180 / Math.PI + ' degrees');
  assert.ok(wet.at(-1).x - still.at(-1).x > .5, 'carried on by ' + (wet.at(-1).x - still.at(-1).x));
});

test('a gentle stop feels much less of it', () => {
  const push = gentle => stopping(10, { water: true, gentle }).at(-1).x - stopping(10, { water: false, gentle }).at(-1).x;
  assert.ok(Math.abs(push(14)) < push(0) * .7);
});

test('a moored boat lies still until the passing ferry\'s waves reach it', () => {
  const water = new BoatWater(), moored = boat('rib'), ferry = boat('ferry', { x: -35, y: -12980, vx: 4 });
  water.main = moored;
  water.peers = [ferry];
  const rest = { heave: null }, seen = [];
  for (let i = 0; i < 24 / dt; i++) {
    step(ferry, null, .9);
    ferry.time = moored.time + dt;
    step(moored, water);
    if (i === Math.round(1 / dt)) rest.heave = moored.heave;
    if (i > 1 / dt) seen.push({ t: i * dt, x: ferry.x, move: Math.abs(moored.heave - rest.heave) });
  }
  const first = seen.find(p => p.move > .015);
  assert.ok(first, 'she rocks');
  assert.ok(first.x > -18, 'not before the ferry is near: ferry at x ' + first.x);
  assert.ok(Math.max(...seen.filter(p => p.t > 16).map(p => p.move)) > .005, 'and goes on for a while');
});

test('a heavy hull of the same length raises a bigger wave than a light one', () => {
  const height = volume => {
    const water = field();
    water.memory = 0;
    for (let i = 0; i < 6 / STEP; i++) {
      const f = water.own;
      f.press.fill(0); f.pressed = null;
      water.stamp(f, { x: -20 + i * STEP * 3, y: 0, theta: 0, length: 7, beam: 2.4, volume });
      water.run(f, STEP);
    }
    let most = 0;
    for (let y = 5; y < 20; y += .75) for (let x = -25; x < 0; x += .75) most = Math.max(most, Math.abs(water.heightAt(x, y)));
    return most;
  };
  assert.ok(height(2) > 2.5 * height(.5));
});

// The ferry, 8.5 knots in open water: what she does to the sea beside her, and
// how far her waves reach a boat moored out there.
test('the ferry sinks the water along her sides and her waves reach 20 m', () => {
  const water = field(() => 20), s = boat('ferry');
  const go = seconds => { for (let i = 0; i < Math.round(seconds / dt); i++) { step(s, water, 1); water.advance(s); } };
  go(30);
  const x = s.x + 25, y = s.y - 20;
  let side = 0, low = 0, high = 0, n = 0;
  for (let t = 0; t < 30; t += 1) {
    for (let i = 0; i < 4; i++) { go(.25); const h = water.heightAt(x, y); low = Math.min(low, h); high = Math.max(high, h); }
    side += water.heightAt(s.x, s.y - 2.4); n++;
  }
  assert.ok(side / n < -.1, 'water beside her ' + side / n);
  assert.ok(high - low > .15, 'wave 20 m off her track ' + (high - low));
});

test('the ferry\'s race runs along a quay and not through it', () => {
  const water = field(x => x < -12 ? 0 : 10), s = boat('ferry');
  const here = { x: s.x, y: s.y };
  for (let t = 0; t < 12; t += dt) {
    step(s, water, .6); Object.assign(s, { ...here, theta: 0, vx: 0, vy: 0, omega: 0 }); water.advance(s);
  }
  const at = (x, y) => water.currentAt(x, here.y + y, false) ?? { x: 0, y: 0 };
  assert.equal(at(-16, 0).x, 0, 'behind the wall');
  assert.ok(at(-10, 8).y > .1 && at(-10, -8).y < -.1, `along the quay ${at(-10, 8).y} ${at(-10, -8).y}`);
});

// Full throttle and hard over, or straight on.
function turning(id, steer, seconds) {
  const s = boat(id, { vx: 8 * KNOT }), water = new BoatWater(), lever = sim.powerboat.leverFor(sim.profiles.get(id), 6000);
  const go = helm => sim.stepBoat(s, { steer: helm, trim: 0, crewPose: 2, helmHold: true, difficulty: 'easy', motor: { throttle: lever } }, { ...calm, boatWater: water }, dt);
  for (let i = 0; i < 10 / dt; i++) go(0);
  let met = 0, roll = 0, own = 0;
  for (let i = 0; i < seconds / dt; i++) {
    go(steer);
    if (i % 12) continue;
    met = Math.max(met, Math.abs(water.sample(water.past.eta, s.x, s.y)));
    roll = Math.max(roll, Math.abs(s.heel));
    own = Math.max(own, water.selfShare);
  }
  return { met, roll: roll * 180 / Math.PI, own };
}

test('in a tight circle she runs into the waves she made before', () => {
  const circle = turning('rib', 1, 14);
  assert.ok(circle.met > .05, 'her old wake under her ' + circle.met);
  assert.ok(circle.roll > 2, 'rolled by ' + circle.roll);
  assert.equal(circle.own, 0, 'and not by the water she is still making');
});

test('running straight she meets none of her own wake', () => {
  const straight = turning('rib', 0, 14);
  assert.ok(straight.met < .005, 'under her ' + straight.met);
  assert.equal(straight.own, 0);
});

// The planing lift makes a single stop sensitive to the last wave under her, so
// the pitching is the mean over four run-ups.
test('a hard stop from speed sets her down smoothly', () => {
  let pitching = 0, roll = 0;
  for (const run of [16, 18, 20, 23]) {
    const s = boat('mahogni', { vx: 20 * KNOT }), water = new BoatWater();
    let lever = sim.powerboat.leverFor(sim.profiles.get('mahogni'), 3500);
    for (let i = 0; i < run / dt; i++) {
      lever = Math.max(.02, Math.min(1, lever + (20 - Math.hypot(s.vx, s.vy) / KNOT) * dt * .02));
      step(s, water, lever);
    }
    let before = s.pitch, fastest = 0;
    for (let i = 1; i <= 8 / dt; i++) {
      step(s, water, 0);
      if (i % 6) continue;
      fastest = Math.max(fastest, Math.abs(s.pitch - before) / (6 * dt));
      roll = Math.max(roll, Math.abs(s.heel));
      before = s.pitch;
    }
    pitching += fastest / 4;
  }
  assert.ok(pitching * 180 / Math.PI < 12, 'pitching at ' + pitching * 180 / Math.PI + ' degrees a second');
  assert.ok(roll * 180 / Math.PI < 1.5, 'rolled by ' + roll * 180 / Math.PI);
});

test('the ferry\'s transverse waves stand 2πv²/g apart behind her', () => {
  for (const knots of [5, 8]) {
    const water = new BoatWater({ depth: () => 60 }), want = knots * KNOT;
    const s = boat('ferry', { vx: want });
    let lever = .6;
    for (let t = 0; t < 45; t += dt) {
      lever = Math.max(0, Math.min(1, lever + (want - s.vx) * dt * .2));
      step(s, water, lever);
      water.advance(s);
    }
    const along = [];
    for (let back = 8; back <= 48; back += .25) along.push(water.heightAt(s.x - back, s.y));
    const mean = along.reduce((a, b) => a + b, 0) / along.length;
    const up = along.map((h, i) => i && along[i - 1] < mean && h >= mean ? i * .25 : null).filter(x => x !== null);
    const gap = (up.at(-1) - up[0]) / (up.length - 1), theory = 2 * Math.PI * s.vx * s.vx / G;
    assert.ok(Math.abs(gap / theory - 1) < .1, `${knots} kn: ${gap.toFixed(2)} m against ${theory.toFixed(2)} m`);
  }
});

test('the ferry\'s race stands up against a quay, and the ferry sinks into her own hollow under way', () => {
  const water = new BoatWater({ depth: x => x < -12 ? 0 : 10 }), s = boat('ferry');
  for (let t = 0; t < 10; t += dt) {
    step(s, water, 1);
    Object.assign(s, { x: 0, y: -13000, theta: 0, vx: 0, vy: 0, omega: 0 });
    water.advance(s);
  }
  const rise = water.heightAt(-11.5, -13000);
  assert.ok(rise > .08 && rise < .5, 'rise at the wall ' + rise);
  const open = new BoatWater({ depth: () => 20 }), runs = boat('ferry', { vx: 4 });
  for (let t = 0; t < 20; t += dt) { step(runs, open, 1); open.advance(runs); }
  const sunk = (open.squat.fore + open.squat.aft) / 2;
  assert.ok(sunk < -.08 && sunk >= -.35, 'sunk ' + sunk);
});

test('eased down she lifts her stern much less than when the throttle is shut', () => {
  const lifted = gentle => {
    const dry = stopping(22, { water: false, gentle }), wet = stopping(22, { water: true, gentle });
    const stern = p => p.heave - p.pitch * sim.profiles.get('rib').length / 2;
    return Math.max(...wet.map((p, i) => stern(p) - stern(dry[i])));
  };
  const hard = lifted(0), eased = lifted(8);
  assert.ok(eased < hard * .6, `eased ${eased} hard ${hard}`);
});

test('at full speed there is a hollow behind her transom in every frame', () => {
  const s = boat('rib', { vx: 6 }), water = new BoatWater(), L = sim.profiles.get('rib').length;
  const lever = sim.powerboat.leverFor(sim.profiles.get('rib'), 5500);
  let highest = -1;
  for (let i = 0; i < 22 / dt; i++) {
    step(s, water, lever);
    if (i * dt > 20) highest = Math.max(highest, water.heightAt(s.x - (L / 2 + .5) * Math.cos(s.theta), s.y - (L / 2 + .5) * Math.sin(s.theta)));
  }
  assert.ok(highest < -.05, 'stands ' + highest);
});

test('the strengths the owner chose are in force',()=>{
 const {TUNE}=sim.boatWater;
 assert.deepEqual([TUNE.past,TUNE.catch],[2,1.5]);
});

test('a small motor boat sinks into her own hollow under way, and it neither drives nor drags her', () => {
  // The same throttle for half a minute, on water that knows her and on water
  // that does not.
  for (const [id, knots] of [['rib', 8], ['speedboat', 6]]) {
    const start = boat(id, { vx: knots * KNOT });
    let lever = .4;
    for (let i = 0; i < 30 / dt; i++) { lever = Math.max(.02, Math.min(1, lever + (knots - Math.hypot(start.vx, start.vy) / KNOT) * dt * .05)); step(start, null, lever); }
    const run = sinks => {
      const s = JSON.parse(JSON.stringify(start)), water = new BoatWater({ depth: () => 60 });
      if (!sinks) water.settleInto = () => {};
      let low = 0;
      for (let i = 0; i < 20 / dt; i++) { step(s, water, lever); water.advance(s); if (i * dt > 10) low += s.heave * dt / 10; }
      return { x: s.x, speed: Math.hypot(s.vx, s.vy), low };
    };
    const flat = run(false), sunk = run(true);
    assert.ok(sunk.low < flat.low - .03, id + ' sinks ' + (flat.low - sunk.low));
    assert.ok(Math.abs(sunk.speed / flat.speed - 1) < .01, id + ' speed ' + sunk.speed + ' ' + flat.speed);
    assert.ok(Math.abs((sunk.x - start.x) / (flat.x - start.x) - 1) < .01, id + ' distance');
  }
});
