/* Typed simulation entry point. Browser scripts and offline consumers use the
 * same model installers. All inputs are SI except met bearings in degrees. */
(function () {
  'use strict';

  /** @typedef {import('./types').RuntimeComponents} RuntimeComponents */
  /** @typedef {import('./types').FieldInputs} FieldInputs */
  /** @typedef {import('./types').BoatState} BoatState */
  /** @typedef {import('./types').ControlInput} ControlInput */
  /** @typedef {import('./types').BoatId} BoatId */
  /** @typedef {import('./types').StartState} StartState */
  /** @typedef {import('./types').StepOptions} StepOptions */

  /** @param {RuntimeComponents} components */
  function createRuntime(components) {
    const { SailPhysics, SailingBoats, SailingSettings, SailingWind, SailingWeather,
      SailingRecovery, SailingGear, SailingTow, SailingPropWash, SailingCloth, SailingContact } = components;

    /**
     * @param {BoatId} profile
     * @param {StartState} initial
     * @param {FieldInputs} field
     * @returns {BoatState}
     */
    function createBoat(profile, initial, field) {
      const state = SailPhysics.createState({ ...initial, boatId: profile }, { ...field, boatId: profile });
      SailingWeather.initialize(state, field);
      return state;
    }

    /**
     * @param {BoatState} state
     * @param {ControlInput} control
     * @param {FieldInputs} field
     * @param {number} dt
     */
    function stepPrepared(state, control, field, dt) {
      SailPhysics.step(state, control, field, dt);
      SailingWeather.step(state, field, dt);
      return state.forces;
    }

    /**
     * @param {BoatState} state
     * @param {ControlInput} control
     * @param {FieldInputs} field
     * @param {number} dt
     * @param {StepOptions} [options]
     */
    function stepBoat(state, control, field, dt, options = {}) {
      const before = state.windClimate, bearing = before?.direction ?? field.direction;
      const own = field.boatId === state.boatId ? field : { ...field, boatId: state.boatId };
      let actual = SailingSettings.advanceWind(state, own, dt);
      if (options.waitForWind !== false && actual.direction !== bearing &&
          actual.shelter !== false && !SailingWind.prepare(actual.direction)) {
        state.windClimate = before;
        actual = SailingSettings.advanceWind(state, { ...own, direction: bearing }, dt);
      }
      if (options.diagnostics) actual.forceDiagnostics = true;
      const water = field.boatWater;
      if (water) {
        // Her water is brought up to date before she moves in it.
        if (state !== water.main && !water.peers.includes(state)) water.main = state;
        if (state === water.main) water.advance(state, water.peers);
        actual = { ...actual, hullWater: water.reader(state) };
      }
      if (!state.tow) return stepPrepared(state, control, actual, dt);
      const profile = SailPhysics.configFor(state);
      SailingTow.step(state, profile, control.tow, actual, dt);
      const forces = stepPrepared(state, control, actual, dt);
      SailingTow.settle(state, profile, dt);
      return forces;
    }

    /**
     * Advance an authoritative guest on the host's prepared sea and clock.
     * @param {BoatState} state
     * @param {ControlInput} control
     * @param {FieldInputs} field
     * @param {number} dt
     * @param {BoatState} host
     * @param {number} nowMs
     */
    function stepFleetBoat(state, control, field, dt, host, nowMs) {
      const localField = { ...field, boatId: state.boatId, crewPose: control.crewPose, sharedSea: host };
      state.time = host.time - dt;
      SailingRecovery.update(state, localField, nowMs);
      // The others' stern waves, where the host keeps their tracks (wakes.js).
      const felt = field.wakes?.reader(state);
      stepPrepared(state, control, felt ? { ...localField, hullWater: felt } : localField, dt);
      SailingRecovery.update(state, localField, nowMs);
      state.windClimate = host.windClimate;
    }

    /** @param {BoatState} state */
    function placeAtSafeSpawn(state) {
      const place = SailingRecovery.safeLocation(state, SailingBoats.get(state.boatId), state.theta);
      state.x = place.x;
      state.y = place.y;
      return place;
    }

    /**
     * Apply a shared clock and sea to a newly constructed hull.
     * @param {BoatState} state
     * @param {BoatState} host
     * @param {boolean} [retainClimate]
     */
    function alignSpawn(state, host, retainClimate = false) {
      state.time = host.time;
      state.seaState = host.seaState;
      state.seaStateRate = host.seaStateRate;
      state.waveProfile = host.waveProfile;
      if (retainClimate) {
        state.windClimate = host.windClimate;
        if (host.atmosphere) state.atmosphere = host.atmosphere;
      }
    }

    /** @param {{id: string, state: BoatState}[]} entries */
    function resolveContacts(entries) {
      return SailingContact.meet(entries, SailingBoats, SailingGear);
    }

    /**
     * The water that one boat's propeller drives runs on past the others.
     * @param {BoatState[]} states
     * @param {number} dt
     */
    function runStreams(states, dt) {
      if (states.length > 1) for (const state of states) SailingPropWash.pushOn(state, states, dt);
    }

    return { wakes: () => new components.SailingWakes.Wakes(), createBoat, stepBoat, stepFleetBoat, runStreams, placeAtSafeSpawn, alignSpawn, resolveContacts,
      fixedDt: SailPhysics.CONFIG.fixedDt,
      // Above this a speed is a broken number, not sailing: the fastest boat with
      // every slider at its top reaches about 126 m/s (tests/top-speed.test.js).
      saneSpeed: 150, profiles: SailingBoats, physics: SailPhysics,
      recovery: SailingRecovery, wind: SailingWind, cloth: SailingCloth };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = createRuntime;
  else {
    const root = /** @type {typeof globalThis & RuntimeComponents & {TackSimulation: ReturnType<typeof createRuntime>}} */ (/** @type {unknown} */ (globalThis));
    root.TackSimulation = createRuntime(root);
  }
})();
