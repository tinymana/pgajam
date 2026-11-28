/**
 * Seeded, deterministic randomness.
 *
 * Integer-only state (sfc32), so output is bit-identical on every JS engine.
 * Math.random is banned in the engine by lint.
 *
 * Streams: every consumer derives its own named stream from a root seed.
 * Adding a random draw to one system (say, vegetation) can therefore never
 * shift the numbers another system (say, green contours) receives.
 */

/** FNV-1a hash of a string to an unsigned 32-bit integer. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** splitmix32-style integer scrambler, used to expand seeds into state. */
function mix(h: number): number {
  h = (h + 0x9e3779b9) | 0;
  let t = h ^ (h >>> 16);
  t = Math.imul(t, 0x21f0aaad);
  t ^= t >>> 15;
  t = Math.imul(t, 0x735a2d97);
  t ^= t >>> 15;
  return t >>> 0;
}

export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;
  private readonly seedLo: number;
  private readonly seedHi: number;

  /** @param seedLo,seedHi two unsigned 32-bit halves of a 64-bit seed. */
  constructor(seedLo: number, seedHi = 0) {
    this.seedLo = seedLo >>> 0;
    this.seedHi = seedHi >>> 0;
    this.a = mix(this.seedLo);
    this.b = mix(this.a ^ this.seedHi);
    this.c = mix(this.b);
    this.d = 1;
    for (let i = 0; i < 12; i++) this.nextU32();
  }

  /** Root generator from a text seed such as a course seed string. */
  static fromString(seed: string): Rng {
    return new Rng(hashString(seed), hashString(`${seed}#hi`));
  }

  /**
   * Derive an independent generator for a named purpose. Depends only on the
   * seed this generator was created with and the name, not on how many
   * numbers have been drawn, so call order between systems does not matter.
   */
  stream(name: string): Rng {
    return new Rng(mix(this.seedLo ^ hashString(name)), mix(this.seedHi ^ hashString(`${name}#hi`)));
  }

  /** Uniform unsigned 32-bit integer. */
  nextU32(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return t >>> 0;
  }

  /** Uniform float in [0, 1). Division by a power of two is exact. */
  next(): number {
    return this.nextU32() / 4294967296;
  }

  /** Uniform float in [lo, hi). */
  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.next();
  }

  /** Uniform integer in [lo, hi], inclusive, without modulo bias. */
  int(lo: number, hi: number): number {
    const span = hi - lo + 1;
    const limit = 4294967296 - (4294967296 % span);
    let v = this.nextU32();
    while (v >= limit) v = this.nextU32();
    return lo + (v % span);
  }
}
