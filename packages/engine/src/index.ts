export * as dmath from "./dmath";
export * as units from "./units";
export { Rng, hashString } from "./rng";
export { BitHasher } from "./hash";
export { CORPORA, runCorpora } from "./selftest";
export { ENGINE_VERSION } from "./version";
export { CLUBS, getClub, type Club } from "./clubs";
export { TUNING, type Tuning, type AeroTuning, type ImpactTuning } from "./tuning";
export { computeLaunch } from "./impact";
export { simulateFlight } from "./flight";
export {
  STANDARD_ENVIRONMENT,
  type Environment,
  type FlightResult,
  type HeightFn,
  type LaunchConditions,
  type ShotInput,
  type ShotType,
  type Vec3,
} from "./types";
