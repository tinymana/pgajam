import { describe, expect, it } from "vitest";
import { Rng, hashString } from "../src/rng";

describe("Rng", () => {
  it("is reproducible from the same seed", () => {
    const a = Rng.fromString("course-7F3K");
    const b = Rng.fromString("course-7F3K");
    for (let i = 0; i < 1000; i++) expect(a.nextU32()).toBe(b.nextU32());
  });

  it("differs between seeds", () => {
    const a = Rng.fromString("course-7F3K");
    const b = Rng.fromString("course-7F3L");
    let same = 0;
    for (let i = 0; i < 1000; i++) if (a.nextU32() === b.nextU32()) same++;
    expect(same).toBeLessThan(3);
  });

  it("named streams are independent of draw order in the parent", () => {
    const fresh = Rng.fromString("seed");
    const used = Rng.fromString("seed");
    for (let i = 0; i < 137; i++) used.nextU32();
    const s1 = fresh.stream("wind");
    const s2 = used.stream("wind");
    for (let i = 0; i < 200; i++) expect(s1.nextU32()).toBe(s2.nextU32());
  });

  it("different stream names give different sequences", () => {
    const root = Rng.fromString("seed");
    const a = root.stream("wind");
    const b = root.stream("terrain");
    let same = 0;
    for (let i = 0; i < 1000; i++) if (a.nextU32() === b.nextU32()) same++;
    expect(same).toBeLessThan(3);
  });

  it("next() is in [0,1) and roughly uniform", () => {
    const r = Rng.fromString("uniform");
    const buckets = new Array<number>(10).fill(0);
    const n = 200000;
    for (let i = 0; i < n; i++) {
      const v = r.next();
      expect(v >= 0 && v < 1).toBe(true);
      buckets[Math.floor(v * 10)]!++;
    }
    for (const count of buckets) expect(Math.abs(count - n / 10)).toBeLessThan(n * 0.004);
  });

  it("int() covers its inclusive range without leaving it", () => {
    const r = Rng.fromString("ints");
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i++) {
      const v = r.int(3, 9);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(9);
      seen.add(v);
    }
    expect(seen.size).toBe(7);
  });

  it("hashString is stable", () => {
    expect(hashString("")).toBe(0x811c9dc5);
    expect(hashString("a")).toBe(0xe40c292c);
  });
});
