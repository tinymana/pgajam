import { BitHasher } from "./hash";
import * as dm from "./dmath";
import { Rng } from "./rng";

/**
 * Milestone 0 determinism corpus.
 *
 * Exercises every dmath function and the RNG over a broad, fixed set of
 * inputs and folds every output bit into one hash. The hash must be identical
 * under Node, Chromium, Firefox and WebKit, and equal to the committed golden
 * value. Later milestones add shot-trajectory corpora alongside this one.
 */
export function m0CorpusHash(): string {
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
