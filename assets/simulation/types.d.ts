// Any id in SailingBoats.ALL; the list itself lives in boats.js.
export type BoatId = string;
export type Difficulty = 'easy' | 'hard';
export type CrewPose = 1 | 2 | 3;

export interface CrewTarget {
  side: -1 | 1;
  pose: CrewPose;
  foreAft: number;
  order: number;
}

export interface ControlInput {
  steer?: number;
  steerDigital?: boolean;
  trim?: number;
  /** What the driver of the car asks for while she is launched from land. */
  tow?: object;
  /** Absolute mainsheet actuator target, in line travel on [0, 1]. */
  sheetTarget?: number;
  trimFast?: boolean;
  /** Held trim key: 1 hauls, -1 eases. Easing for half a second lets the sheet run. */
  trimKey?: -1 | 0 | 1;
  crewPose?: CrewPose;
  /** Absolute crew command. Null means hold the last accepted target. */
  crewInput?: (CrewTarget & { epoch: number }) | null;
  /** On Hard, signed values choose a side independently of wind. Zero holds the current side. */
  crew?: number;
  foreAft?: number;
  difficulty?: Difficulty;
  spinnaker?: boolean;
  downwindType?: 'spinnaker' | 'gennaker' | 'code0';
  rig?: { reef?: number; headsail?: number; jibSheet?: number; extraSheet?: number };
  /** The rest of the boat's gear; see docs/udstyr-aftale.md. Null and undefined both mean the usual setting. */
  gear?: {
    board?: number | null; rudderUp?: boolean | null; anchor?: boolean | null; rode?: number | null; release?: boolean | null; heaveTo?: boolean | null;
    vang?: number | null; traveller?: number | null; preventer?: boolean | null; mooring?: boolean | null; engine?: number | null; /** Bow thruster, 1 turns her to starboard. It runs only while the engine is on. */ bow?: number | null; furl?: number | null;
    berth?: boolean | null; fenders?: boolean | null; pilot?: { mode: 'off' | 'course' | 'wind'; value?: number } | null;
  };
  /** Ferry and RIB: engine order and bow thruster on [-1, 1], and the switches on the bridge.
   * On the RIB `bow` works the two engines against each other, and `trim` swings them in (-1) or out (1)
   * while it is held. `trimAuto: false` leaves them where they were put. */
  motor?: { throttle?: number; bow?: number; ramp?: boolean; moor?: boolean; lights?: boolean; searchlight?: boolean; horn?: boolean; trim?: number; trimAuto?: boolean };
}

export interface FieldInputs {
  /** Reference wind in m/s and bearing FROM in degrees. */
  speed: number;
  direction: number;
  gusts: number;
  windSeed?: number;
  /** Target wave height in metres and independent chop on [0, 1]. */
  waveHeight?: number;
  chop?: number;
  waves?: number;
  sharedSea?: Pick<BoatState, 'seaState' | 'seaStateRate' | 'waveProfile'>;
  shelter?: boolean;
  difficulty?: Difficulty;
  forceDiagnostics?: boolean;
  boatId?: BoatId;
  /** The other boats' stern waves, where no water grid holds them (wakes.js). */
  wakes?: { reader(state: BoatState): unknown };
  hullWater?: unknown;
  crewPose?: CrewPose;
  autoBalance?: boolean;
  autoRecovery?: boolean;
  /** The buoys of the course. A boat that runs into one pushes it aside. */
  marks?: { id: string; x: number; y: number; scale?: number; role?: string }[];
}

export interface WaterSample {
  height: number;
  dx: number;
  dy: number;
  velocity: number;
  waterVx: number;
  waterVy: number;
  waterVz: number;
  waterAx: number;
  waterAy: number;
  /** Vertical acceleration of the water itself. */
  waterAz?: number;
  curvature: number;
}

export interface FieldSamplers {
  water?(east: number, north: number, time: number, field: FieldInputs, depth?: number): WaterSample;
  wind?(east: number, north: number, time: number, field: FieldInputs, height?: number): {
    vx: number; vy: number; speed: number; gust?: number; exposure?: number; meanSpeed?: number;
  };
}

export interface BoatPose {
  x: number;
  y: number;
  heave: number;
  theta: number;
  heel: number;
  pitch: number;
  vx: number;
  vy: number;
  heaveVelocity: number;
  omega: number;
  heelRate: number;
  pitchRate: number;
  /** Elapsed physical time in seconds. */
  time: number;
}

export interface BoatState extends BoatPose {
  boatId: BoatId;
  rudder: number;
  sheet: number;
  boom: number;
  /** Angular limits in radians and estimated reaction at the boom in Nm. */
  sheetLoad?: { limit: number; stop: number; taut: boolean; momentNm: number; mechanicalStop: boolean };
  /** Last accepted manual choice, including while automatic balance or recovery is active. */
  crewTarget: CrewTarget;
  /** Car, trailer and slipway while she is launched from land. */
  tow?: object | null;
  /** Hard Laser just reboarded with the sail released. The next crew command resumes manual hiking. */
  reboardedInside?: boolean;
  crewEase?: number | null;
  /** Active actuator targets and their current physical positions. */
  crewPose: CrewPose;
  crewSide: number;
  crewPoseBlend: number;
  crewSideBlend: number;
  windClimate?: Pick<FieldInputs, 'speed' | 'direction' | 'gusts'> & { gustAlong?: number; gustAcross?: number };
  waveProfile?: object;
  atmosphere?: object;
  seaState: number;
  seaStateRate?: number;
  recovering: boolean;
  capsized: boolean;
  forces: Diagnostics;
  /** What the gear is doing. Exists only once gear has been used; read it with SailingGear.read. */
  gear?: object;
}

export type StartState = Partial<BoatPose & Pick<BoatState,
  'crewPose' | 'crewPoseBlend' | 'crewSide' | 'crewSideBlend' | 'sheet' | 'rudder' | 'boom'>>;

export interface Diagnostics {
  yaw?: number;
  yawSail?: number;
  yawBoard?: number;
  yawRudder?: number;
  yawDamping?: number;
  yawHull?: number;
  weight?: number;
  buoyancy?: number;
  rudder?: { wet?: number; axialFlow?: number };
  ledger?: Record<string, {
    force: { x: number; y: number; z: number };
    moment: { roll: number; pitch: number; yaw: number };
  }>;
}
export interface StepOptions {
  diagnostics?: boolean;
  /** Preserve an already prepared direction until a new coastal grid is ready. */
  waitForWind?: boolean;
}
export interface RuntimeComponents {
  SailPhysics: {
    CONFIG: { fixedDt: number };
    configFor(state: BoatState): object;
    createState(initial: StartState & { boatId: BoatId }, field: FieldInputs): BoatState;
    step(state: BoatState, control: ControlInput, field: FieldInputs, dt: number): BoatState;
    windwardCrewSide(wind?: { tws: number; twa: number | null }): number;
  };
  SailingSettings: {
    advanceWind(state: BoatState, field: FieldInputs, dt: number): FieldInputs;
  };
  SailingWeather: {
    initialize(state: BoatState, field: FieldInputs): object;
    step(state: BoatState, field: FieldInputs, dt: number): object;
  };
  SailingWind: { prepare(direction: number): boolean };
  SailingWakes: { Wakes: new () => { record(states: object[], time: number): void; reader(state: object): unknown } };
  SailingRecovery: {
    update(state: BoatState, field: FieldInputs, nowMs: number): object;
    safeLocation(state: BoatState, profile: object, heading: number): { x: number; y: number };
  };
  SailingBoats: { get(id: BoatId): object };
  /** The car and trailer that carry the boat until she floats. */
  SailingPropWash: { pushOn(state: BoatState, others: BoatState[], dt: number): void };
  SailingTow: {
    step(state: BoatState, profile: object, order: object | undefined, field: FieldInputs, dt: number): void;
    settle(state: BoatState, profile: object, dt: number): void;
  };
  /** Presses the fenders between two boats and writes down knocks. */
  SailingGear?: object;
  SailingCloth?: object;
  /** Everything solid: quays, piles, the bed and the other boats. */
  SailingContact: {
    meet(entries: { id: string; state: BoatState }[], boats: RuntimeComponents['SailingBoats'],
      gear?: object): {
      pairs: object[];
      touched: Set<string>;
    };
  };
}
