// Driving down through Faaborg with a boat behind the car: the way itself, the
// ground, and everything that may not be driven through.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSimulation } = require('../assets/simulation/node.js');
const sim = createSimulation(), { town: Town, tow: Tow, physics: P, slipway: Slip } = sim, port = Town.port, dt = 1 / 60;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function rig(id, difficulty = 'easy', place = Town.start()) {
  const env = { ...P.DEFAULT_ENV, boatId: id, windSpeed: 4, waves: 0, gusts: 0, difficulty }, s = P.createState({ boatId: id, x: 0, y: 0 }, env);
  Tow.begin(s, id, { difficulty, place });
  return { s, t: s.tow, step: ask => sim.stepBoat(s, { steer: 0, difficulty, motor: { throttle: 0, trimAuto: true }, tow: ask }, env, dt) };
}
// A driver who looks a little ahead along the way and slows down for the bends.
function driver(t, most) {
  const car = t.car, x = car.x + 3.22 * Math.cos(car.theta), y = car.y + 3.22 * Math.sin(car.theta), g = Town.guide(x, y), v = Math.abs(car.speed);
  const goal = Town.ahead(g.done + 3.6 + .35 * v), off = wrap(Math.atan2(goal.y - car.y, goal.x - car.x) - car.theta), wheel = -Math.atan(6.44 * Math.sin(off) / Math.hypot(goal.x - car.x, goal.y - car.y));
  const bend = Math.max(...[4, 9, 15, 22].map(k => Math.abs(wrap(Town.ahead(g.done + k).theta - car.theta)))), want = g.left < 18 ? 1.5 : most / (1 + 2.6 * bend);
  const drive = clamp((want - v) * 1.2, -1, 1);
  return { left: g.left, ask: { wheel, steer: clamp(wheel / .59, -1, 1), drive: car.speed < .2 && drive < 0 ? 0 : drive } };
}

for (const id of ['rib', 'jetski']) for (const difficulty of ['easy', 'hard'])
  test(`the ${id} can be towed the whole way down without touching anything, ${difficulty}`, () => {
    const g = rig(id, difficulty), { t } = g; let worst = -1, steep = 0, time = 0, left = Infinity;
    g.step({ park: false });
    for (; time < 260 && left > 4; time += dt) { const d = driver(t, 7); left = d.left; g.step(d.ask); worst = Math.max(worst, Tow.outside(t)); steep = Math.min(steep, t.car.pitch); }
    assert.ok(left <= 4, `kom frem, mangler ${left.toFixed(0)} m`); assert.equal(t.bumps, 0); assert.ok(worst < 0, `fri hele vejen, ${worst.toFixed(2)}`);
    // Down the hill of the old town, and level with the quay at the end.
    assert.ok(steep < -5 * Math.PI / 180 && steep > -10 * Math.PI / 180, `fald ${(steep * 57.3).toFixed(1)}°`); assert.ok(Math.abs(t.car.heave - Slip.top) < .08);
    assert.ok(t.lashed && t.strap.on && t.hitched);
    // From where he ends, the slipway is near.
    const { u, v } = Slip.local(t.car.x, t.car.y); assert.ok(Math.hypot(u, v) < 50);
  });

test('no house, car or tree can be driven through, however fast', () => {
  for (const id of ['rib', 'jetski']) for (const difficulty of ['easy', 'hard']) for (let k = 0; k < 12; k++) {
    const from = Town.ahead(40 + k * 36), g = rig(id, difficulty, from), { t } = g, before = Tow.outside(t); if (before > 0) continue;
    let worst = -1; g.step({ park: false });
    for (let i = 0; i < 60 * 9; i++) { g.step({ drive: 1, steer: i > 90 ? k % 2 ? .7 : -.7 : 0 }); worst = Math.max(worst, Tow.outside(t)); }
    assert.ok(worst < .02, `${id} ${difficulty} ${k}: ${worst.toFixed(3)} m inde`);
  }
});

test('on Easy the driver brakes for a wall, on Hard the car hits it', () => {
  const hit = difficulty => { const g = rig('jetski', difficulty, { x: port.cx + 110, y: port.cy + 50.7, theta: -.21 }); g.step({ park: false }); let hard = 0;
    for (let i = 0; i < 60 * 14; i++) { g.step({ drive: 1, steer: i > 240 && i < 288 ? -.8 : 0 }); if (g.t.notice === 'bump') hard = Math.max(hard, g.t.knock); } return hard; };
  assert.ok(hit('easy') < 1, 'næsten standset'); assert.ok(hit('hard') > 5, 'i fart');
});

test('the car cannot leave dry land except down the slipway', () => {
  const g = rig('jetski', 'hard', { x: port.cx + 95, y: port.cy - 36, theta: -Math.PI / 2 }), { t } = g; g.step({ park: false });
  for (let i = 0; i < 60 * 8; i++) g.step({ drive: 1, steer: 0 });
  assert.ok(Town.shore(t.car.x + 4.1 * Math.cos(t.car.theta), t.car.y + 4.1 * Math.sin(t.car.theta)) <= .02, 'forenden er på kajen'); assert.ok(t.car.heave > 1.4);
});

test('the ground is even under the wheels, and grass holds less than asphalt', () => {
  let last = null; for (let s = 0; s < Town.length; s += .5) { const p = Town.ahead(s), h = Town.height(p.x, p.y); assert.ok(Number.isFinite(h) && h > 1.3 && h < 13); if (last != null) assert.ok(Math.abs(h - last) < .12, `ved ${s} m`); last = h; }
  const street = Town.ahead(200); assert.equal(Town.surface(street.x, street.y), 'asphalt');
  const kinds = new Set(); for (let x = -250; x < 250; x += 9) for (let y = -60; y < 250; y += 9) if (Town.shore(port.cx + x, port.cy + y) < 0) kinds.add(Town.surface(port.cx + x, port.cy + y));
  assert.deepEqual([...kinds].sort(), ['asphalt', 'grass', 'gravel', 'paving']);
  // Outside the town the slipway's own height still rules.
  assert.equal(Town.height(port.cx + 2000, port.cy), Slip.top);
});

test('the way is told corner by corner, and always leads nearer', () => {
  let left = Infinity, turns = new Set(), hands = []; for (let s = 0; s < Town.length; s += 2) { const p = Town.ahead(s), g = Town.guide(p.x, p.y); assert.ok(g.left < left && g.aside < .01); left = g.left; assert.ok(g.toRamp > g.left);
    if (g.turn && g.turn.in < 3 && !turns.has(Math.round((s + g.turn.in) / 14))) { turns.add(Math.round((s + g.turn.in) / 14)); hands.push(g.turn.hand); } }
  assert.ok(hands.length >= 5 && hands.includes('left') && hands.includes('right'));
});
