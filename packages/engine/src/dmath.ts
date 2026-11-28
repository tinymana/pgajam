/**
 * Deterministic math.
 *
 * ECMAScript guarantees bit-identical results across engines only for
 * + - * / and Math.sqrt (IEEE 754 correctly rounded). Math.sin, cos, atan2,
 * exp, log, pow etc. are implementation-approximated and may differ between
 * V8, SpiderMonkey and JavaScriptCore.
 *
 * Everything here is built from the guaranteed operations with a fixed
 * evaluation order, so results are bit-identical everywhere. Accuracy is
 * within a few ulp of the true value, which is far beyond what golf needs;
 * reproducibility is the property that matters.
 *
 * The engine must use these instead of the Math equivalents. ESLint enforces it.
 */

export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
export const HALF_PI = 1.5707963267948966;
export const QUARTER_PI = 0.7853981633974483;
export const LN2 = 0.6931471805599453;
export const DEG = PI / 180;

// Cody–Waite split of pi/2 for accurate range reduction.
const PIO2_HI = 1.5707963267341256; // first 33 bits of pi/2
const PIO2_LO = 6.077100506506192e-11; // pi/2 - PIO2_HI
const TWO_OVER_PI = 0.6366197723675814;

// Split of ln 2 for exp range reduction.
const LN2_HI = 0.6931471803691238;
const LN2_LO = 1.9082149292705877e-10;
const INV_LN2 = 1.4426950408889634;

/** sin on [-pi/4, pi/4], Taylor series in Horner form. */
function sinKernel(r: number): number {
  const z = r * r;
  let p = 1 / 355687428096000; // 1/17!
  p = p * z - 1 / 1307674368000; // 1/15!
  p = p * z + 1 / 6227020800; // 1/13!
  p = p * z - 1 / 39916800; // 1/11!
  p = p * z + 1 / 362880; // 1/9!
  p = p * z - 1 / 5040; // 1/7!
  p = p * z + 1 / 120; // 1/5!
  p = p * z - 1 / 6; // 1/3!
  return r + r * z * p;
}

/** cos on [-pi/4, pi/4], Taylor series in Horner form. */
function cosKernel(r: number): number {
  const z = r * r;
  let p = 1 / 20922789888000; // 1/16!
  p = p * z - 1 / 87178291200; // 1/14!
  p = p * z + 1 / 479001600; // 1/12!
  p = p * z - 1 / 3628800; // 1/10!
  p = p * z + 1 / 40320; // 1/8!
  p = p * z - 1 / 720; // 1/6!
  p = p * z + 1 / 24; // 1/4!
  p = p * z - 1 / 2; // 1/2!
  return 1 + z * p;
}

/**
 * Reduce x to r in [-pi/4, pi/4] with x = k*(pi/2) + r.
 * Accurate for |x| up to ~1e6 rad, far beyond any angle the engine produces.
 */
function reduce(x: number): { r: number; q: number } {
  const k = Math.floor(x * TWO_OVER_PI + 0.5);
  const r = x - k * PIO2_HI - k * PIO2_LO;
  // q = k mod 4, always 0..3
  const q = k - 4 * Math.floor(k / 4);
  return { r, q };
}

export function sin(x: number): number {
  if (x !== x || x === Infinity || x === -Infinity) return NaN;
  if (x === 0) return x;
  const { r, q } = reduce(x);
  if (q === 0) return sinKernel(r);
  if (q === 1) return cosKernel(r);
  if (q === 2) return -sinKernel(r);
  return -cosKernel(r);
}

export function cos(x: number): number {
  if (x !== x || x === Infinity || x === -Infinity) return NaN;
  const { r, q } = reduce(x);
  if (q === 0) return cosKernel(r);
  if (q === 1) return -sinKernel(r);
  if (q === 2) return -cosKernel(r);
  return sinKernel(r);
}

export function tan(x: number): number {
  return sin(x) / cos(x);
}

/** atan for |x| <= 1 via two half-angle reductions, then a short series. */
function atanUnit(x: number): number {
  // atan(x) = 2 atan(x / (1 + sqrt(1 + x^2))); applied twice gives |t| <= 0.199
  let t = x / (1 + Math.sqrt(1 + x * x));
  t = t / (1 + Math.sqrt(1 + t * t));
  const z = t * t;
  let p = 1 / 25;
  p = 1 / 23 - z * p;
  p = 1 / 21 - z * p;
  p = 1 / 19 - z * p;
  p = 1 / 17 - z * p;
  p = 1 / 15 - z * p;
  p = 1 / 13 - z * p;
  p = 1 / 11 - z * p;
  p = 1 / 9 - z * p;
  p = 1 / 7 - z * p;
  p = 1 / 5 - z * p;
  p = 1 / 3 - z * p;
  p = 1 - z * p;
  return 4 * (t * p);
}

export function atan(x: number): number {
  if (x !== x) return NaN;
  if (x > 1) return HALF_PI - atanUnit(1 / x);
  if (x < -1) return -HALF_PI - atanUnit(1 / x);
  return atanUnit(x);
}

export function atan2(y: number, x: number): number {
  if (x !== x || y !== y) return NaN;
  if (x === 0) {
    if (y > 0) return HALF_PI;
    if (y < 0) return -HALF_PI;
    return 0;
  }
  const a = atan(y / x);
  if (x > 0) return a;
  return y >= 0 ? a + PI : a - PI;
}

export function asin(x: number): number {
  if (!(x >= -1 && x <= 1)) return NaN;
  return atan2(x, Math.sqrt((1 - x) * (1 + x)));
}

export function acos(x: number): number {
  if (!(x >= -1 && x <= 1)) return NaN;
  return atan2(Math.sqrt((1 - x) * (1 + x)), x);
}

/** Exact 2^k for integer k in the normal double range. */
function pow2(k: number): number {
  let result = 1;
  let base = k < 0 ? 0.5 : 2;
  let n = k < 0 ? -k : k;
  while (n > 0) {
    if (n % 2 === 1) result *= base;
    base *= base;
    n = Math.floor(n / 2);
  }
  return result;
}

export function exp(x: number): number {
  if (x !== x) return NaN;
  if (x > 709.78) return Infinity;
  if (x < -745.13) return 0;
  const k = Math.floor(x * INV_LN2 + 0.5);
  const r = x - k * LN2_HI - k * LN2_LO; // |r| <= ln2/2
  let p = 1 / 6227020800; // 1/13!
  p = p * r + 1 / 479001600;
  p = p * r + 1 / 39916800;
  p = p * r + 1 / 3628800;
  p = p * r + 1 / 362880;
  p = p * r + 1 / 40320;
  p = p * r + 1 / 5040;
  p = p * r + 1 / 720;
  p = p * r + 1 / 120;
  p = p * r + 1 / 24;
  p = p * r + 1 / 6;
  p = p * r + 1 / 2;
  p = p * r + 1;
  p = p * r + 1;
  // Split the scaling so that results near the subnormal range stay exact.
  if (k < -1000) return p * pow2(k + 1000) * pow2(-1000);
  return p * pow2(k);
}

const SQRT_HALF = 0.7071067811865476;
const SQRT_TWO = 1.4142135623730951;

/** Natural logarithm. */
export function log(x: number): number {
  if (x !== x || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return Infinity;
  // Scale into [sqrt(1/2), sqrt(2)) using exact multiplications by powers of two.
  let m = x;
  let e = 0;
  while (m >= SQRT_TWO) {
    m *= 0.5;
    e += 1;
  }
  while (m < SQRT_HALF) {
    m *= 2;
    e -= 1;
  }
  // log(m) = 2 atanh(s), s = (m-1)/(m+1), |s| <= 0.1716
  const s = (m - 1) / (m + 1);
  const z = s * s;
  let p = 1 / 23;
  p = 1 / 21 + z * p;
  p = 1 / 19 + z * p;
  p = 1 / 17 + z * p;
  p = 1 / 15 + z * p;
  p = 1 / 13 + z * p;
  p = 1 / 11 + z * p;
  p = 1 / 9 + z * p;
  p = 1 / 7 + z * p;
  p = 1 / 5 + z * p;
  p = 1 / 3 + z * p;
  p = 1 + z * p;
  return e * LN2_HI + (e * LN2_LO + 2 * s * p);
}

/**
 * x^y. Non-negative integer exponents up to 64 use exact repeated
 * multiplication; everything else goes through exp(y * log(x)).
 * Negative bases are supported only for integer exponents.
 */
export function pow(x: number, y: number): number {
  if (x !== x || y !== y) return NaN;
  if (y === 0) return 1;
  const yInt = Math.floor(y) === y;
  if (yInt && y > 0 && y <= 64) {
    let result = 1;
    let base = x;
    let n = y;
    while (n > 0) {
      if (n % 2 === 1) result *= base;
      base *= base;
      n = Math.floor(n / 2);
    }
    return result;
  }
  if (x === 0) return y > 0 ? 0 : Infinity;
  if (x < 0) {
    if (!yInt) return NaN;
    const mag = exp(y * log(-x));
    return y % 2 === 0 ? mag : -mag;
  }
  return exp(y * log(x));
}

export function hypot(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
