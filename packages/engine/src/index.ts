export * as dmath from "./dmath";
export * as units from "./units";
export { Rng, hashString } from "./rng";
export { BitHasher } from "./hash";
export { CORPORA, runCorpora } from "./selftest";
export { ENGINE_VERSION } from "./version";
export { CLUBS, getClub, type Club } from "./clubs";
export { TUNING, type Tuning, type AeroTuning, type ImpactTuning, type GroundTuning, type SurfaceTuning } from "./tuning";
export { computeLaunch, NO_MODIFIERS, type ImpactModifiers } from "./impact";
export { simulateFlight } from "./flight";
export {
  SURFACE,
  SURFACE_NAMES,
  Terrain,
  distance,
  type CourseData,
  type HoleData,
  type Point2,
  type Pond,
  pondNorm,
  pondReach,
  type SurfaceId,
  type Tree,
} from "./course";
export { buildCourse, buildFlatCourse, edgeDistances, landformHeight, type CourseSpec, type EdgeDistances, type HoleSpec, type GreenSpec, type Landform } from "./courseBuilder";
export { demoCourse, DEMO_COURSE_SPEC } from "./courses/demo";
export { RANGE_COUNT, RANGE_NAMES, rangeLayout, rangeOfWeek, rangeTerrain, type RangeLayout } from "./courses/ranges";
export { puttingLayout, puttingTerrain, type PuttingLayout } from "./courses/putting";
export {
  simulateShot,
  fullCarry,
  puttDistance,
  type ShotContext,
  type ShotEvent,
  type ShotEventType,
  type ShotOutcome,
  type ShotResult,
} from "./shot";
export { applyShot, scoreName, startHole, strokeLimit, type HoleState } from "./round";
export {
  NO_MOMENTUM,
  ON_FIRE_CARRY_YARDS,
  isIceCold,
  momentumAfterHole,
  momentumAfterShot,
  momentumCarryBonus,
  momentumLevel,
  momentumSweetScale,
  type MomentumLevel,
  type MomentumState,
} from "./momentum";
export { bearingCdeg, planShot, suggestClub, targetAlong } from "./bot";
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
export {
  BIOMES,
  GENERATOR_VERSION,
  biomeForSeed,
  buildLoop,
  courseName,
  courseYards,
  generateCourse,
  generateCourseSteps,
  validateLoop,
  type Biome,
  type BiomeId,
  type GeneratedCourse,
  type GenerationStep,
  type LoopInfo,
  type LoopReport,
} from "./generator";
export { PLANTS, plantFor, plantsOf, type Plant, type PlantKind } from "./plants";
