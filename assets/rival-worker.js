'use strict';
/* The computer boats sail here, beside the game, so that they take no time
 * from the pictures and the player's own boat. */
importScripts('settings.js', 'simulation/boat-modules.js');
importScripts(...self.TackBoatModules.map(name => 'simulation/' + name + '.js'), 'simulation/boats.js', 'simulation/guests.js', 'archipelago.js', 'sea-chart.js', 'sea-depth-data.js', 'kanal.js', 'archipelago-relief.js', 'outer-map-data.js', 'outer-map.js', 'simulation/slipway.js', 'simulation/town.js', 'simulation/pickup.js', 'simulation/tow.js',
  'simulation/terrain.js', 'shelter.js', 'water-depth.js', 'wind-field.js', 'simulation/ferry.js', 'simulation/ferry-azimuth.js', 'simulation/ignition.js', 'simulation/powerboat.js', 'simulation/jetski.js', 'simulation/windsurf-falls.js', 'simulation/windsurf.js', 'simulation/gear.js', 'simulation/tube.js', 'simulation/sail-cloth.js', 'simulation/contact.js', 'simulation/prop-wash.js', 'simulation/sea-spectrum.js', 'simulation/physics.js',
  'simulation/foils.js', 'simulation/recovery.js', 'simulation/weather.js', 'simulation/course.js', 'simulation/runtime.js', 'simulation/boat-water.js');
importScripts('race-rules.js', 'rival-helm.js', 'rivals.js');

const precomputed = self.location.search === '?fields=precomputed';
if (precomputed) importScripts('archipelago-fields.js');
else importScripts('land-cover-data.js', 'land-cover.js');

const Sim = { ...self.TackSimulation, Course: self.SailingCourse, terrain: self.SailingWorld };
const dt = Sim.fixedDt;
let fleet = null, run = 0, world = null, coarse = false, behind = 0, cost = 0;

async function handle(data) {
  if (precomputed) await self.TackArchipelagoFieldsReady;
  if (data.action === 'start') {
    run = data.run; world = data.world; coarse = false; behind = 0;
    fleet = self.TackRivals.create({ sim: Sim, env: data.env, model: data.model, boatId: data.boatId, count: data.count, level: data.level, world, gunTime: data.gunTime, numbers: data.numbers });
    publish();
    return;
  }
  if (!fleet || data.run !== run || data.action !== 'advance') return;
  const started = performance.now();
  // Never more than a second behind: a longer gap is let go.
  if (data.world.time - world.time > 1) world.time = data.world.time - 1;
  const owed = data.world.time - world.time;
  // Falling behind, the far ones are reckoned half as often.
  behind = owed > .2 ? behind + 1 : Math.max(0, behind - 1);
  if (behind > 10) coarse = true;
  while (data.world.time - world.time > dt * .5 && performance.now() - started < 120) {
    const left = data.world.time - world.time;
    Object.assign(world, data.world, { time: world.time + Math.min(dt, left) });
    const before = performance.now();
    fleet.step(dt, { world, gunTime: data.gunTime, env: data.env, player: data.player, lee: data.lee, coarse });
    // What a step of the computer boats takes, smoothed, in milliseconds.
    cost += (performance.now() - before - cost) * .02;
  }
  // What the boat can do is measured a little at a time. A slow machine whose
  // fleet takes the whole slice still gives the measuring some, so that the
  // boats know her before long and not never.
  const until = Math.max(started + 14, performance.now() + 8);
  while (!fleet.measured && performance.now() < until) fleet.learn(4);
  publish();
}

function publish() {
  postMessage({
    type: 'rivals', run, time: world.time, coarse, cost, measured: fleet.measured, numbers: fleet.measured ? fleet.numbers : undefined,
    boats: Object.fromEntries(fleet.boats.map(b => [b.id, fleet.pack(b.state)])),
    races: Object.fromEntries(fleet.boats.map(b => [b.id, { index: b.course.index, started: b.course.started, finished: b.course.finished, time: b.time }]))
  });
}

// One message at a time, in the order they came.
let queue = Promise.resolve();
onmessage = ({ data }) => {
  queue = queue.then(() => handle(data)).catch(error => postMessage({ type: 'rivals-failed', run: data.run, message: error.message }));
};
