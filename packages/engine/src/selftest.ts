import { planShot } from "./bot";
import { CLUBS } from "./clubs";
import { demoCourse } from "./courses/demo";
import * as dm from "./dmath";
import { simulateFlight } from "./flight";
import { buildLoop, generateCourse } from "./generator";
import { BitHasher } from "./hash";
import { computeLaunch } from "./impact";
import { Rng, hashString } from "./rng";
import { applyShot, startHole } from "./round";
import { simulateShot } from "./shot";
import { TUNING } from "./tuning";
import type { Environment, ShotInput } from "./types";
import { CENTIDEGREE } from "./units";

/**
 * Milestone 0 determinism corpus.
 *
 * Exercises every dmath function and the RNG over a broad, fixed set of
 * inputs and folds every output bit into one hash. The hash must be identical
 * under Node, Chromium, Firefox and WebKit, and equal to the committed golden
 * value.
 */
function m0Corpus(): string {
  const h = new BitHasher();
  const rng = Rng.fromString("m0-corpus");

  // RNG: raw output, floats, bounded ints, and derived streams.
  for (let i = 0; i < 2000; i++) h.u32(rng.nextU32());
  for (let i = 0; i < 500; i++) h.f64(rng.next());
  for (let i = 0; i < 500; i++) h.u32(rng.int(-50, 977));
  const wind = rng.stream("wind");
  const terrain = rng.stream("terrain");
  for (let i = 0; i < 200; i++) h.u32(wind.nextU32()).u32(terrain.nextU32());

  // Trig over many turns, plus values clustered at awkward points.
  const angles = Rng.fromString("m0-angles");
  for (let i = 0; i < 4000; i++) {
    const x = angles.range(-40, 40);
    h.f64(dm.sin(x)).f64(dm.cos(x)).f64(dm.tan(x));
  }
  for (let k = -16; k <= 16; k++) {
    for (const eps of [0, 1e-9, -1e-9, 1e-15, -1e-15]) {
      const x = k * dm.QUARTER_PI + eps;
      h.f64(dm.sin(x)).f64(dm.cos(x));
    }
  }

  // Inverse trig.
  const inv = Rng.fromString("m0-inverse");
  for (let i = 0; i < 3000; i++) {
    const y = inv.range(-500, 500);
    const x = inv.range(-500, 500);
    h.f64(dm.atan2(y, x)).f64(dm.atan(y));
    const u = inv.range(-1, 1);
    h.f64(dm.asin(u)).f64(dm.acos(u));
  }
  for (const y of [0, 1, -1]) for (const x of [0, 1, -1]) h.f64(dm.atan2(y, x));

  // exp / log / pow.
  const el = Rng.fromString("m0-explog");
  for (let i = 0; i < 3000; i++) {
    const x = el.range(-30, 30);
    const e = dm.exp(x);
    h.f64(e).f64(dm.log(e));
    const base = el.range(0.001, 400);
    const p = el.range(-4, 4);
    h.f64(dm.log(base)).f64(dm.pow(base, p)).f64(dm.pow(base, el.int(0, 9)));
  }
  for (const x of [0, 1, 2, 0.5, 1e-300, 1e300, 709, -745]) h.f64(dm.exp(x)).f64(dm.log(x));

  return h.digest();
}

/**
 * Milestone 1 determinism corpus: full ball flights.
 *
 * Several hundred shots across every club with varied power, strike, face,
 * path, aim, wind, air density and sloping ground. Every trajectory sample
 * and landing value is folded into the hash.
 */
// The original twelve measured clubs, so this corpus is unaffected by later additions to the bag.
const FLIGHT_CLUBS = CLUBS.filter((c) => !c.putter && !c.estimated);

function m1Corpus(): string {
  const h = new BitHasher();
  const rng = Rng.fromString("m1-corpus");
  for (let i = 0; i < 360; i++) {
    const club = FLIGHT_CLUBS[i % FLIGHT_CLUBS.length]!;
    const input: ShotInput = {
      clubId: club.id,
      aimCdeg: rng.int(0, 35999),
      powerMil: rng.int(250, 1000),
      pathCdeg: rng.int(-800, 800),
      faceCdeg: rng.int(-800, 800),
      strikeMil: rng.int(400, 1000),
      shotType: "full",
    };
    const env: Environment = {
      airDensity: rng.range(0.95, 1.3),
      windX: rng.range(-12, 12),
      windZ: rng.range(-12, 12),
    };
    const slopeX = rng.range(-0.06, 0.06);
    const slopeZ = rng.range(-0.06, 0.06);
    const ground = (x: number, z: number): number => slopeX * x + slopeZ * z;
    const launch = computeLaunch(input, club, { x: 0, y: 0, z: 0 }, TUNING);
    const flight = simulateFlight(launch, env, ground, TUNING, input.aimCdeg * CENTIDEGREE);
    for (let s = 0; s < flight.samples.length; s++) h.f64(flight.samples[s]!);
    const { landing, stats } = flight;
    h.f64(landing.velocity.x).f64(landing.velocity.y).f64(landing.velocity.z).f64(landing.spinRate);
    h.f64(stats.carry).f64(stats.apex).f64(stats.landAngle).f64(stats.offline).f64(stats.hangTime);
  }
  return h.digest();
}

/**
 * Milestone 2 determinism corpus: complete shots on real terrain.
 *
 * Builds the demo course from its spec (hashing the terrain itself), then
 * plays scripted and random shots through flight, bounces, roll, hazards and
 * putting, hashing every trajectory and outcome.
 */
function m2Corpus(): string {
  const h = new BitHasher();
  const terrain = demoCourse();
  const course = terrain.course;
  for (let i = 0; i < course.heights.length; i += 7) h.f64(course.heights[i]!);
  for (let i = 0; i < course.surfaces.length; i += 5) h.u32(course.surfaces[i]!);

  const hashShot = (result: ReturnType<typeof simulateShot>): void => {
    for (let s = 0; s < result.samples.length; s++) h.f64(result.samples[s]!);
    h.u32(result.events.length).u32(result.final.surface).u32(result.outcome.length);
    h.f64(result.stats.carry).f64(result.stats.total).f64(result.stats.toPin).f64(result.stats.duration);
  };

  // The bot plays each hole in three different winds.
  const winds = [
    { airDensity: 1.225, windX: 0, windZ: 0 },
    { airDensity: 1.19, windX: 5.5, windZ: -2 },
    { airDensity: 1.25, windX: -3, windZ: 6 },
  ];
  for (const env of winds) {
    for (const hole of course.holes) {
      let state = startHole(hole);
      for (let n = 0; n < 12 && !state.complete; n++) {
        const input = planShot(terrain, hole, state.ball, env, n + 1);
        const result = simulateShot(terrain, { ball: state.ball, pin: hole.pin, env, carryBonus: 0, seed: n + 1 }, input);
        hashShot(result);
        state = applyShot(state, result);
      }
      h.u32(state.strokes);
    }
  }

  // Random shots from tees, fairways, rough and greens.
  const rng = Rng.fromString("m2-corpus");
  for (let i = 0; i < 160; i++) {
    const hole = course.holes[i % course.holes.length]!;
    const club = CLUBS[rng.int(0, CLUBS.length - 1)]!;
    const from = i % 4 === 0 ? hole.tee : i % 4 === 1 ? hole.greenCenter : { x: hole.greenCenter.x + rng.range(-60, 60), z: hole.greenCenter.z + rng.range(-60, 60) };
    const input: ShotInput = {
      clubId: club.id,
      aimCdeg: rng.int(0, 35999),
      powerMil: rng.int(60, 1000),
      pathCdeg: rng.int(-700, 700),
      faceCdeg: rng.int(-700, 700),
      strikeMil: rng.int(400, 1000),
      shotType: club.putter ? "putt" : "full",
    };
    const env: Environment = { airDensity: rng.range(1.0, 1.28), windX: rng.range(-8, 8), windZ: rng.range(-8, 8) };
    hashShot(simulateShot(terrain, { ball: from, pin: hole.pin, env, carryBonus: i % 5 === 0 ? 4.572 : 0, seed: i }, input));
  }
  return h.digest();
}

/**
 * Phase 2 determinism corpus: procedural generation.
 *
 * Generates two complete courses and hashes everything about them: routing,
 * hazards, the shaped terrain, and the scripted golfers' validation rounds.
 * A generated course must be the same course on every machine.
 */
function m3Corpus(): string {
  const h = new BitHasher();
  for (const [seed, biome] of [
    ["m3-corpus", undefined],
    ["m3-links", "links"],
  ] as const) {
    const course = generateCourse(seed, biome);
    h.u32(hashString(course.name)).u32(hashString(course.biome)).u32(course.par).u32(course.difficulty).f64(course.length);
    course.loops.forEach((loop, index) => {
      h.u32(loop.attempts);
      for (const hole of loop.spec.holes) {
        h.u32(hole.par).f64(hole.fairwayWidth).f64(hole.fairwayStart);
        for (const p of hole.path) h.f64(p.x).f64(p.z);
        h.f64(hole.green.rx).f64(hole.green.rz).f64(hole.green.pinDX).f64(hole.green.pinDZ);
        for (const b of hole.bunkers) h.f64(b.x).f64(b.z).f64(b.r);
      }
      for (const pond of loop.spec.ponds) h.f64(pond.x).f64(pond.z).f64(pond.rx);
      for (const strokes of loop.scratch) h.u32(strokes);
      for (const strokes of loop.bogey) h.u32(strokes);
      const terrain = buildLoop(course, index).course;
      for (let i = 0; i < terrain.heights.length; i += 11) h.f64(terrain.heights[i]!);
      for (let i = 0; i < terrain.surfaces.length; i += 13) h.u32(terrain.surfaces[i]!);
      h.u32(terrain.trees.length);
    });
  }
  return h.digest();
}

/** Every determinism corpus, by id. Each must match golden/hashes.json on every platform. */
export const CORPORA: readonly { readonly id: string; readonly title: string; readonly run: () => string }[] = [
  { id: "m0", title: "math + rng", run: m0Corpus },
  { id: "m1", title: "ball flight", run: m1Corpus },
  { id: "m2", title: "full shots", run: m2Corpus },
  { id: "m3", title: "course generation", run: m3Corpus },
];

export function runCorpora(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const corpus of CORPORA) result[corpus.id] = corpus.run();
  return result;
}
