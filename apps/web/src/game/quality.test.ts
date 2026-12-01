import { describe, expect, it } from "vitest";
import { AutoQuality } from "./quality";

/** Feed `frames` frames `gap` ms apart, from `t`; returns the time after the last. */
function run(q: AutoQuality, frames: number, gap: number, t = 0): number {
  for (let i = 0; i < frames; i++) {
    t += gap;
    q.frame(t);
  }
  return t;
}

describe("auto-quality", () => {
  it("leaves a fast device alone", () => {
    const q = new AutoQuality(2);
    run(q, 600, 16.7);
    expect(q.ratio).toBe(2);
    expect(q.log).toEqual([]);
  });

  it("steps down on a slow device, and stops at the floor", () => {
    const q = new AutoQuality(2);
    // Drawing-bound: a frame's time goes with the pixels drawn, 200 ms at full resolution, still too slow at the floor.
    let t = 1;
    for (let i = 0; i < 40; i++) t = run(q, 60, 200 * (q.ratio / 2) ** 2, t);
    expect(q.ratio).toBe(0.75);
    expect(q.log.length).toBeGreaterThan(3);
  });

  it("undoes a step that did not help (a frame-rate cap) and stops lowering", () => {
    const q = new AutoQuality(2);
    let t = run(q, 61, 33.3, 1);
    expect(q.ratio).toBe(1.7);
    t = run(q, 60, 33.3, t);
    expect(q.ratio).toBe(2);
    run(q, 600, 33.3, t);
    expect(q.ratio).toBe(2);
  });

  it("climbs back when there is headroom, but not into a ratio that was too slow", () => {
    const q = new AutoQuality(2);
    let t = run(q, 61, 30, 1); // too slow at 2
    expect(q.ratio).toBe(1.7);
    t = run(q, 60, 20, t); // the step helped
    t = run(q, 60 * 4, 15, t); // then plenty of headroom
    expect(q.ratio).toBeLessThan(2);
    expect(q.ratio).toBeLessThanOrEqual(1.95);
  });

  it("ignores pauses and single hitches", () => {
    const q = new AutoQuality(2);
    let t = 1;
    for (let i = 0; i < 300; i++) {
      t += i % 30 === 0 ? 400 : 16.7; // a hitch every half second
      q.frame(t);
    }
    t += 60_000; // a hidden tab
    q.frame(t);
    run(q, 120, 16.7, t);
    expect(q.ratio).toBe(2);
  });
});
