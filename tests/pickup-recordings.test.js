const test = require('node:test');
const assert = require('node:assert/strict');
require('../assets/pickup-recordings.js');
const R = globalThis.TackPickupRecordings;

// A stand-in for the browser's sound: it keeps what was started and stopped.
function deck() {
  const ran = [], param = () => ({ value: 0, setTargetAtTime(v) { this.value = v; } });
  const node = extra => ({ connect(x) { return x; }, disconnect() {}, ...extra });
  const ctx = { currentTime: 0, createGain: () => node({ gain: param() }), createBiquadFilter: () => node({ frequency: param(), Q: param() }),
    createBufferSource: () => { const n = node({ playbackRate: param(), start(at, from) { n.from = from; ran.push(n); }, stop() { n.done = true; } }); return n; } };
  return { ctx, ran, out: node({}), playing: name => ran.filter(n => n.buffer.name === name && !n.done).length, begun: name => ran.filter(n => n.buffer.name === name).length };
}
const sound = name => ({ name, duration: 1.9 }), heard = { pipe: 0, share: 0, load: 0 };

test('a recorded engine is never played far from its own speed', () => {
  for (let rpm = 500; rpm <= 4000; rpm += 50) for (const load of [0, .5, 1]) {
    const b = R.blend(rpm, load);
    if (b.idle > .15) assert.ok(b.rate.idle >= .8 && b.rate.idle <= 1.6, `idle at ${rpm}`);
    if (b.pull > .15) assert.ok(b.rate.pull >= .5 && b.rate.pull <= 1.8, `pull at ${rpm}`);
    assert.ok(b.idle ** 2 + b.pull ** 2 > .2 && b.synth >= .3 && b.synth <= 1);
  }
  assert.ok(R.blend(760, 0).pull < .01 && R.blend(2000, 1).idle < .01);
});

test('the back alarm sounds astern with the engine running, and at no other time', () => {
  const d = deck(), e = R.engine(d.ctx, d.out, sound), go = (running, astern) => { d.ctx.currentTime += .5; e.update(heard, 900, running, astern); return d.playing('back-alarm'); };
  assert.equal(go(true, false), 0); assert.equal(go(true, true), 1); assert.equal(go(true, true), 1);
  assert.equal(go(true, false), 0); assert.equal(go(true, true), 1); assert.equal(go(false, true), 0);
  assert.equal(d.begun('back-alarm'), 2); e.stop();
});

test('the engine is heard to start once and to stop once', () => {
  const d = deck(), e = R.engine(d.ctx, d.out, sound), go = running => { d.ctx.currentTime += 2; return e.update(heard, 760, running, false); };
  go(true); go(true); go(true); assert.equal(d.begun('pickup-start'), 1); assert.equal(d.begun('pickup-stop'), 0);
  assert.equal(go(false), 0); go(false); assert.equal(d.begun('pickup-stop'), 1);
  assert.ok(go(true) >= 0 && go(true) > .3); assert.equal(d.begun('pickup-start'), 2); e.stop();
});

test('without recordings the synthesised pickup is heard as before', () => {
  const d = deck(), e = R.engine(d.ctx, d.out, () => null);
  assert.equal(e.update(heard, 900, true, true), 1); assert.equal(d.ran.length, 0);
});

test('the winch gives sixteen clicks for one turn of the handle, whatever the picture rate', () => {
  const c = R.clicks(sound);
  for (const steps of [400, 97]) for (const way of [1, -1]) { let n = 0; for (let i = 0; i < steps; i++) n += c.teeth(.1 + way * 2 * Math.PI * i / steps, .1 + way * 2 * Math.PI * (i + 1) / steps); assert.equal(n, 16); }
});
