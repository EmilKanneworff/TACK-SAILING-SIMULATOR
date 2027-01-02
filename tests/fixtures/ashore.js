// Shared by the test and the recording of going ashore: a boat made fast at a
// long, free quay in Faaborg, and a walker steered by the keys.

// Runs in the page. Quays with thirty odd metres of free ground inside and open
// water outside, longest free stretch first, nearest the harbour's middle.
function findQuays(length) {
  const W = SailingWorld, town = SailingTown, port = town.port;
  const walk = TackWalk.rules({ town, slip: SailingSlipway, world: W, tow: SailingTow, landing: TackFerryLanding });
  const found = [];
  for (const island of W.ISLANDS.filter(i => i.id === 'fyn' || i.id === 'faaborg-havnekvarter')) for (const [first, last] of island.quays || []) for (let i = first + 1; i <= last; i++) {
    const a = island.points[i - 1], b = island.points[i], len = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    if (len < length) continue;
    for (const side of [1, -1]) {
      const nx = -uy * side, ny = ux * side, at = (s, d) => ({ x: a.x + ux * s + nx * d, y: a.y + uy * s + ny * d });
      for (let s = 2; s + length <= len; s += 3) {
        const middle = at(s + 6, 0);
        if (!Array.from({ length: length * 2 }, (_, k) => at(s + k / 2, 1.3)).every(p => walk.stand(p.x, p.y) !== null)) continue;
        if (!Array.from({ length: 30 }, (_, k) => at(s + k % 10 * 1.4, -2 - 3 * Math.floor(k / 10))).every(p => walk.ground(p.x, p.y) === null && W.dockClear(p.x, p.y, 1.2) && W.heightAt(p.x, p.y) < -1.2)) continue;
        found.push({ a: { x: a.x, y: a.y }, ux, uy, nx, ny, s, far: Math.hypot(middle.x - port.cx, middle.y - port.cy) });
      }
    }
  }
  return found.sort((p, q) => p.far - q.far);
}

const point = (q, s, d) => ({ x: q.a.x + q.ux * s + q.nx * d, y: q.a.y + q.uy * s + q.ny * d });

async function moorInFaaborg(page, url, boat, options = {}) {
  await page.goto(url);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(id => { document.querySelector('#boatPicker [data-boat="' + id + '"]').click(); }, boat);
  await page.click('#startButton', { force: true });
  await page.waitForTimeout(800);
  const quays = await page.evaluate(findQuays, 34);
  if (!quays.length) throw new Error('No free quay');
  const q = quays[options.quay || 0];
  await page.evaluate(([q]) => {
    const s = SAILING_GAME.state, beam = SailingBoats.get(s.boatId).beam;
    const off = -(beam / 2 + .55);
    s.x = q.a.x + q.ux * (q.s + 6) + q.nx * off; s.y = q.a.y + q.uy * (q.s + 6) + q.ny * off;
    s.theta = Math.atan2(q.uy, q.ux); s.vx = s.vy = s.omega = 0;
  }, [q]);
  await page.waitForTimeout(500);
  await page.evaluate(() => TackGear.order('berth', true));
  await page.waitForFunction(() => SAILING_GAME.state.gear?.berth?.phase === 'fast', null, { timeout: 120000 });
  await page.waitForFunction(() => SAILING_GAME.walker.spot, null, { timeout: 30000 });
  return { q, along: s => point(q, q.s + s, 1.3) };
}

const place = page => page.evaluate(() => { const w = SAILING_GAME.walker, at = w.at; return { x: at.x, y: at.y, h: at.h, turn: w.turn }; });

// Step towards it with W, A, S and D, whichever way he faces, as a player does.
// With `run` Shift is held. Returns the fastest he was seen to go.
async function walkTo(page, to, near = .9, run = false) {
  let fastest = 0;
  for (let i = 0; i < 400; i++) {
    const at = await place(page), far = Math.hypot(to.x - at.x, to.y - at.y);
    if (far < near) return fastest;
    const off = Math.atan2(to.y - at.y, to.x - at.x) - at.turn, keys = run ? ['ShiftLeft'] : [];
    if (Math.cos(off) > .38) keys.push('KeyW'); else if (Math.cos(off) < -.38) keys.push('KeyS');
    if (Math.sin(off) > .38) keys.push('KeyA'); else if (Math.sin(off) < -.38) keys.push('KeyD');
    for (const key of keys) await page.keyboard.down(key);
    // Under a loaded machine few pictures are drawn a second: give him the time to get going.
    if (run && far > 6) await page.waitForFunction(() => SAILING_GAME.walker.pace > 4.1, null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(Math.min(far / (run ? 5 : 1.4), run ? 1.2 : .7) * 1000);
    fastest = Math.max(fastest, await page.evaluate(() => SAILING_GAME.walker.pace));
    for (const key of keys) await page.keyboard.up(key);
  }
  throw new Error('Never got there: ' + JSON.stringify({ to, at: await place(page) }));
}

// Runs in the page. The way on foot from where he stands to the nearest boat
// asleep that he can reach: points to walk through, and the boat.
function findWay(wanted) {
  const town = SailingTown, walk = SAILING_GAME.walker.walk, at = SAILING_GAME.walker.at, STEP = .25;
  const all = TackWalk.asleep(TackSleepers, town.port, SailingBoats), boats = all.filter(b => !wanted || b.id === wanted), key = (i, j) => i + ',' + j;
  const toGo = (x, y) => Math.min(...boats.map(b => Math.hypot(b.x - x, b.y - y)));
  // A star, its open points in buckets of a metre.
  const from = new Map([[key(0, 0), null]]), high = new Map([[key(0, 0), at.h]]), open = [], push = (i, j, gone) => {
    const f = Math.floor(gone + 1.5 * toGo(at.x + i * STEP, at.y + j * STEP));
    (open[f] ||= []).push([i, j, gone]);
    return f;
  };
  push(0, 0, 0);
  for (let f = 0, n = 0; f < open.length && n < 3e6;) {
    if (!open[f]?.length) { f++; continue; }
    const [i, j, gone] = open[f].pop(), x = at.x + i * STEP, y = at.y + j * STEP; n++;
    // Near enough, and nearer than any other: that one the game offers him.
    const gap = b => TackWalk.hullGap(b, x, y), boat = boats.find(b => gap(b) < TackWalk.REACH - .5 && all.every(o => o === b || gap(o) > gap(b) + 1.2));
    if (boat) {
      const way = [];
      for (let k = key(i, j); k; k = from.get(k)) { const [a, b] = k.split(',').map(Number); way.unshift({ x: at.x + a * STEP, y: at.y + b * STEP }); }
      return { id: boat.id, name: SailingBoats.get(boat.id).name, x: boat.x, y: boat.y, theta: boat.theta, far: gone, way: way.filter((_, k) => k % 6 === 5 || k === way.length - 1) };
    }
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = key(i + a, j + b);
      // No higher or lower at a step than he can take (walk.js).
      const z = from.has(k) ? null : walk.stand(at.x + (i + a) * STEP, at.y + (j + b) * STEP);
      if (z === null || Math.abs(z - high.get(key(i, j))) > .8) continue;
      high.set(k, z); from.set(k, key(i, j)); f = Math.min(f, push(i + a, j + b, gone + STEP));
    }
  }
  return null;
}

module.exports = { moorInFaaborg, walkTo, place, findQuays, findWay };
