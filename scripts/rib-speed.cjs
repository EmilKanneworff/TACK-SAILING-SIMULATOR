'use strict';
// Runs RIB 600 at every engine speed on flat water with 2300 kg and draws the
// result beside the speeds measured on the real boat: docs/billeder/rib-fart.svg.
const fs = require('node:fs'), path = require('node:path');
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');
const MEASURED = [[1000, 5.6], [2000, 10.3], [3000, 24.3], [4000, 35.0], [5000, 42.9], [6000, 52.2]];
const KNOT = .514444;

function speedAt(sim, rpm, start) {
  const env = { speed: 0, direction: 0, gusts: 0, waveHeight: 0, chop: 0, shelter: false, difficulty: 'easy' };
  const s = sim.createBoat('rib', { x: 0, y: -13000, theta: 0, vx: start * KNOT, vy: 0, load: 'full', ...(start > 15 && { heave: .4, pitch: .04 }) }, env);
  const motor = { throttle: sim.powerboat.leverFor(sim.profiles.get('rib'), rpm) };
  let sum = 0, n = 0;
  for (let i = 0; i < 25 * 60; i++) {
    sim.stepBoat(s, { steer: 0, trim: 0, crewPose: 2, helmHold: true, difficulty: 'easy', motor }, env, sim.fixedDt);
    if (i >= 22 * 60) { sum += Math.hypot(s.vx, s.vy) / KNOT; n++; }
  }
  return sum / n;
}
const guess = rpm => { let i = 1; while (i < MEASURED.length - 1 && rpm > MEASURED[i][0]) i++; const [a, p] = MEASURED[i - 1], [b, q] = MEASURED[i]; return Math.max(3, p + (q - p) * (rpm - a) / (b - a)); };

if (!isMainThread) {
  const sim = require('../assets/simulation/node').createSimulation();
  parentPort.postMessage(workerData.map(rpm => [rpm, speedAt(sim, rpm, guess(rpm))]));
} else (async () => {
  const steps = [];
  for (let rpm = 800; rpm <= 6000; rpm += 200) steps.push(rpm);
  const shares = [0, 1, 2].map(k => steps.filter((_, i) => i % 3 === k));
  const line = (await Promise.all(shares.map(share => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: share }); w.once('message', ok); w.once('error', no); })))).flat().sort((a, b) => a[0] - b[0]);
  const at = Object.fromEntries(line), W = 860, H = 480, L = 58, R = 46, T = 86, B = 56;
  const x = rpm => L + (rpm - 500) / 5750 * (W - L - R), y = kn => H - B - kn / 60 * (H - T - B), da = v => v.toFixed(1).replace('.', ',');
  const text = (px, py, s, more = '') => `<text x="${px.toFixed(1)}" y="${py.toFixed(1)}" ${more}>${s}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="RIB 600: målt og simuleret fart ved hvert omdrejningstal" font-family="system-ui,sans-serif" font-size="13" fill="#666">
<rect width="${W}" height="${H}" fill="#fff"/>
${text(L, 26, 'RIB 600: fart ved hvert omdrejningstal', 'font-size="17" font-weight="600" fill="#191919"')}
<circle cx="${L + 6}" cy="45" r="5" fill="#f47230"/>${text(L + 18, 49, 'Målt på den rigtige båd')}
<path d="M${L + 186} 45h22" stroke="#257de0" stroke-width="2.5"/>${text(L + 215, 49, 'Spillet, 2300 kg og fladt vand')}
${[0, 10, 20, 30, 40, 50, 60].map(kn => `<path d="M${L} ${y(kn).toFixed(1)}H${W - R}" stroke="${kn ? '#ececec' : '#9c9c9c'}"/>` + text(L - 10, y(kn) + 4, kn, 'text-anchor="end"')).join('\n')}
${[1000, 2000, 3000, 4000, 5000, 6000].map(rpm => text(x(rpm), H - B + 20, rpm / 1000 + '.000', 'text-anchor="middle"')).join('\n')}
${text(L - 10, T - 14, 'knob', 'text-anchor="end"')}${text(W - R, H - 12, 'omdrejninger i minuttet', 'text-anchor="end"')}
<path d="M${line.map(([r, v]) => x(r).toFixed(1) + ' ' + y(v).toFixed(1)).join('L')}" fill="none" stroke="#257de0" stroke-width="2.5" stroke-linejoin="round"/>
${MEASURED.map(([r, v]) => `<circle cx="${x(r).toFixed(1)}" cy="${y(v).toFixed(1)}" r="5" fill="#f47230" stroke="#fff" stroke-width="2"><title>${r} o/min: målt ${da(v)} knob, spillet ${da(at[r])} knob</title></circle>` + text(x(r) + 10, y(v) + 17, da(v), 'fill="#191919"')).join('\n')}
</svg>
`;
  const file = path.join(__dirname, '../docs/billeder/rib-fart.svg');
  fs.writeFileSync(file, svg);
  for (const [r, v] of MEASURED) console.log(String(r).padStart(5), 'målt', da(v).padStart(5), 'spillet', da(at[r]).padStart(5), ((at[r] / v - 1) * 100).toFixed(1).replace('.', ',') + ' %');
})();
