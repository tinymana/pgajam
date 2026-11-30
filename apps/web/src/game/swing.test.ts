import { describe, expect, it } from "vitest";
import { readSwing } from "./swing";

describe("the swing read-out", () => {
  it("calls a straight, clean swing perfect", () => {
    expect(readSwing({ powerMil: 1000, pathCdeg: 0, faceCdeg: 0, strikeMil: 980 }, false)).toEqual({ path: 0, strike: 98, power: 100, verdict: "PERFECT · STRAIGHT AND CLEAN", perfect: true });
  });

  it("says which way the push went, and by how much", () => {
    const right = readSwing({ powerMil: 800, pathCdeg: 210, faceCdeg: 0, strikeMil: 960 }, false);
    expect(right.verdict).toBe("PUSHED RIGHT 2.1°");
    expect(right.path).toBeGreaterThan(0);
    const left = readSwing({ powerMil: 800, pathCdeg: -800, faceCdeg: 0, strikeMil: 960 }, false);
    expect(left.verdict).toBe("PULLED LEFT 8.0°");
    expect(left.path).toBe(-1);
  });

  it("names a turned face and a wobbly strike together", () => {
    expect(readSwing({ powerMil: 700, pathCdeg: 0, faceCdeg: 120, strikeMil: 650 }, false).verdict).toBe("FACE OPEN · BENDS RIGHT · WOBBLY STRIKE");
    expect(readSwing({ powerMil: 700, pathCdeg: 0, faceCdeg: -120, strikeMil: 900 }, false).verdict).toBe("FACE SHUT · BENDS LEFT · A LITTLE WOBBLY");
  });

  it("does not call a putt perfect (perfect swings are a full-swing matter)", () => {
    expect(readSwing({ powerMil: 300, pathCdeg: 0, faceCdeg: 0, strikeMil: 990 }, true).verdict).toBe("STRAIGHT AND CLEAN");
  });
});
