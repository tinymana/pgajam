import { CLUBS } from "./clubs";
import * as dm from "./dmath";
import { simulateFlight } from "./flight";
import { BitHasher } from "./hash";
import { computeLaunch } from "./impact";
import { Rng } from "./rng";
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
function m1Corpus(): string {
  const h = new BitHasher();
  const rng = Rng.fromString("m1-corpus");
  for (let i = 0; i < 360; i++) {
    const club = CLUBS[i % CLUBS.length]!;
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

/** Every determinism corpus, by id. Each must match golden/hashes.json on every platform. */
export const CORPORA: readonly { readonly id: string; readonly title: string; readonly run: () => string }[] = [
  { id: "m0", title: "math + rng", run: m0Corpus },
  { id: "m1", title: "ball flight", run: m1Corpus },
];

export function runCorpora(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const corpus of CORPORA) result[corpus.id] = corpus.run();
  return result;
}
