/* Tests may use Math.* as the reference implementation. */
import { describe, expect, it } from "vitest";
import * as dm from "../src/dmath";
import { Rng } from "../src/rng";

/** Relative-or-absolute closeness. */
function close(actual: number, expected: number, tol: number): boolean {
  const scale = Math.max(1, Math.abs(expected));
  return Math.abs(actual - expected) <= tol * scale;
}

function sweep(n: number, lo: number, hi: number, seed: string): number[] {
  const r = Rng.fromString(seed);
  return Array.from({ length: n }, () => r.range(lo, hi));
}

describe("dmath accuracy against the platform Math library", () => {
  it("sin / cos / tan", () => {
    for (const x of sweep(20000, -100, 100, "trig")) {
      expect(close(dm.sin(x), Math.sin(x), 1e-14), `sin(${x})`).toBe(true);
      expect(close(dm.cos(x), Math.cos(x), 1e-14), `cos(${x})`).toBe(true);
    }
    for (const x of sweep(5000, -1.5, 1.5, "tan")) {
      expect(close(dm.tan(x), Math.tan(x), 1e-13), `tan(${x})`).toBe(true);
    }
  });

  it("stays accurate for large angles", () => {
    for (const x of sweep(5000, -1e5, 1e5, "bigtrig")) {
      expect(close(dm.sin(x), Math.sin(x), 1e-10), `sin(${x})`).toBe(true);
      expect(close(dm.cos(x), Math.cos(x), 1e-10), `cos(${x})`).toBe(true);
    }
  });

  it("atan / atan2 / asin / acos", () => {
    for (const x of sweep(20000, -1000, 1000, "atan")) {
      expect(close(dm.atan(x), Math.atan(x), 1e-14), `atan(${x})`).toBe(true);
    }
    const ys = sweep(10000, -50, 50, "atan2y");
    const xs = sweep(10000, -50, 50, "atan2x");
    ys.forEach((y, i) => {
      const x = xs[i]!;
      expect(close(dm.atan2(y, x), Math.atan2(y, x), 1e-14), `atan2(${y},${x})`).toBe(true);
    });
    for (const u of sweep(10000, -1, 1, "asin")) {
      expect(close(dm.asin(u), Math.asin(u), 1e-13), `asin(${u})`).toBe(true);
      expect(close(dm.acos(u), Math.acos(u), 1e-13), `acos(${u})`).toBe(true);
    }
  });

  it("exp / log / pow", () => {
    for (const x of sweep(20000, -50, 50, "exp")) {
      const want = Math.exp(x);
      expect(Math.abs(dm.exp(x) - want) <= 1e-14 * want, `exp(${x})`).toBe(true);
    }
    for (const x of sweep(20000, 1e-6, 1e6, "log")) {
      expect(close(dm.log(x), Math.log(x), 1e-14), `log(${x})`).toBe(true);
    }
    const bases = sweep(10000, 0.01, 300, "powb");
    const exps = sweep(10000, -5, 5, "powe");
    bases.forEach((b, i) => {
      const e = exps[i]!;
      const want = Math.pow(b, e);
      expect(Math.abs(dm.pow(b, e) - want) <= 1e-12 * want, `pow(${b},${e})`).toBe(true);
    });
  });

  it("exact identities and edge cases", () => {
    expect(dm.sin(0)).toBe(0);
    expect(dm.cos(0)).toBe(1);
    expect(dm.exp(0)).toBe(1);
    expect(dm.log(1)).toBe(0);
    expect(dm.pow(2, 10)).toBe(1024);
    expect(dm.pow(-2, 3)).toBe(-8);
    expect(dm.pow(7.5, 0)).toBe(1);
    expect(dm.atan2(0, -1)).toBe(dm.PI);
    expect(dm.atan2(1, 0)).toBe(dm.HALF_PI);
    expect(dm.atan2(0, 0)).toBe(0);
    expect(dm.exp(1000)).toBe(Infinity);
    expect(dm.exp(-1000)).toBe(0);
    expect(dm.log(0)).toBe(-Infinity);
    expect(dm.sin(NaN)).toBeNaN();
    expect(dm.sin(Infinity)).toBeNaN();
    expect(dm.log(-1)).toBeNaN();
    expect(dm.asin(1.0001)).toBeNaN();
    expect(dm.pow(-2, 0.5)).toBeNaN();
  });

  it("sin^2 + cos^2 = 1 to within rounding", () => {
    for (const x of sweep(10000, -200, 200, "pyth")) {
      const s = dm.sin(x);
      const c = dm.cos(x);
      expect(Math.abs(s * s + c * c - 1)).toBeLessThan(4e-16);
    }
  });
});
