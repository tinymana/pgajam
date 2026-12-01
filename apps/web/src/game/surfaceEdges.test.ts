import { describe, expect, it } from "vitest";
import { sampleField, signedDistance } from "./surfaceEdges";

describe("surface edges", () => {
  it("measures signed distance to a disc's edge", () => {
    const cols = 41;
    const rows = 41;
    const inside = (i: number): boolean => Math.hypot((i % cols) + 0.5 - 20.5, Math.floor(i / cols) + 0.5 - 20.5) < 10;
    const sdf = signedDistance(inside, cols, rows);
    // Centre: about 10 m in. Far corner: well outside. On the rim: near zero.
    expect(sampleField(sdf, cols, rows, 20.5, 20.5)).toBeGreaterThan(9);
    expect(sampleField(sdf, cols, rows, 1, 1)).toBeLessThan(-15);
    expect(Math.abs(sampleField(sdf, cols, rows, 30.5, 20.5))).toBeLessThan(0.8);
  });

  it("gives a smooth contour along a diagonal edge, not a staircase", () => {
    const cols = 30;
    const rows = 30;
    const inside = (i: number): boolean => (i % cols) > Math.floor(i / cols);
    const sdf = signedDistance(inside, cols, rows);
    // Walking straight along the edge, the distance barely changes (a staircase would swing by ±0.5).
    const along: number[] = [];
    for (let t = 8; t < 20; t += 0.25) along.push(sampleField(sdf, cols, rows, t + 0.5, t));
    const spread = Math.max(...along) - Math.min(...along);
    expect(spread).toBeLessThan(0.3);
  });
});
