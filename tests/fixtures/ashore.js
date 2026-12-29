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
  await page.evaluate(id => { const pick = document.getElementById('introBoat'); pick.value = id; pick.onchange(); }, boat);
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

// Turn towards it with A and D, and walk with W, as a player does.
async function walkTo(page, to, near = .9) {
  for (let i = 0; i < 400; i++) {
    const at = await place(page), far = Math.hypot(to.x - at.x, to.y - at.y);
    if (far < near) return;
    const aim = Math.atan2(to.y - at.y, to.x - at.x), off = Math.atan2(Math.sin(aim - at.turn), Math.cos(aim - at.turn));
    const turn = Math.abs(off) > .15, key = turn ? (off > 0 ? 'KeyA' : 'KeyD') : 'KeyW';
    await page.keyboard.down(key);
    await page.waitForTimeout(turn ? Math.abs(off) / 2.4 * 800 : Math.min(far / 1.8, .7) * 1000);
    await page.keyboard.up(key);
  }
  throw new Error('Never got there: ' + JSON.stringify({ to, at: await place(page) }));
}

module.exports = { moorInFaaborg, walkTo, place, findQuays };
