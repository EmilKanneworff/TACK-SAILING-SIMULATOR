'use strict';

// Private dependency scope. The same installers run against the browser's
// compatibility namespace when loaded as classic scripts.
const createRuntime = require('./runtime');
function createSimulation(fieldSamplers = {}) {
  const scope = { performance, TackFieldSamplers: fieldSamplers,
    SailingSettings: require('../settings') };
  for (const install of [
    ...require('./boat-modules').map(name => require('./' + name)), require('./boats'), require('./guests'), require('../archipelago'), require('../sea-chart'), require('../sea-depth-data'), require('../kanal'), require('../archipelago-relief'), require('../outer-map-data'), require('../outer-map'), require('./slipway'), require('./town'), require('./pickup'), require('./tow'),
    require('./terrain'), require('../shelter'), require('../water-depth'), require('../land-cover-data'), require('../land-cover'), require('../wind-field'),
    require('./ferry'), require('./ferry-lines'), require('./ferry-azimuth'), require('./ignition'), require('./powerboat'), require('./jetski'), require('./windsurf-falls'), require('./windsurf'), require('./gear'), require('./tube'), require('./sail-cloth'), require('../coast-data'), require('../coast'), require('../sleepers'), require('./contact'), require('./prop-wash'), require('./sea-spectrum'), require('./boat-water'), require('./physics'), require('./foils'), require('./recovery'), require('./weather'), require('./course')
  ]) install(scope);
  return { ...createRuntime(scope), Course: scope.SailingCourse, map: scope.ArchipelagoData, terrain: scope.SailingWorld,
    foils: scope.FoilingPhysics, gear: scope.SailingGear, contact: scope.SailingContact, shelter: scope.SailingShelter, powerboat: scope.SailingPowerboat, jet: scope.SailingJet, board: scope.SailingBoard, slipway: scope.SailingSlipway, town: scope.SailingTown, pickup: scope.SailingPickup, tow: scope.SailingTow, propWash: scope.SailingPropWash, rotorWash: scope.TackRotorWash, boatWater: scope.SailingBoatWater, water: scope.SailingWater, ferries: scope.TackFerryLines, chart: scope.SeaChart };
}

module.exports = { createSimulation };
