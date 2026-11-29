import { describe, expect, it } from "vitest";
import { TOUCH_STEPS, touchLevel, touchMeterSpeed, touchSweet, visionLevel, visionShare } from "./traits";

describe("traits", () => {
  it("a new golfer starts at level 1 of each", () => {
    expect(touchLevel(0)).toEqual({ level: 1, max: 10, have: 0, next: 10 });
    expect(visionLevel(0)).toEqual({ level: 1, max: 5, have: 0, next: 5 });
  });

  it("levels arrive exactly at their thresholds and stop at the top", () => {
    expect(touchLevel(9).level).toBe(1);
    expect(touchLevel(10).level).toBe(2);
    expect(touchLevel(100).level).toBe(6);
    expect(touchLevel(320)).toEqual({ level: 10, max: 10, have: 320, next: null });
    expect(touchLevel(99_999).level).toBe(10);
    expect(visionLevel(39).level).toBe(4);
    expect(visionLevel(40).next).toBeNull();
    expect(TOUCH_STEPS).toEqual([...TOUCH_STEPS].sort((a, b) => a - b));
  });

  it("touch widens the sweet spot from 70% to the standard at level 6 and 115% at level 10, never narrowing on the way", () => {
    expect(touchSweet(1)).toBeCloseTo(0.7, 6);
    expect(touchSweet(6)).toBeCloseTo(1, 6);
    expect(touchSweet(10)).toBeCloseTo(1.15, 6);
    for (let l = 1; l < 10; l++) expect(touchSweet(l + 1)).toBeGreaterThan(touchSweet(l));
  });

  it("the click meter runs 20% fast for a new golfer and at standard speed from level 6", () => {
    expect(touchMeterSpeed(1)).toBeCloseTo(1.2, 6);
    expect(touchMeterSpeed(6)).toBe(1);
    expect(touchMeterSpeed(10)).toBe(1);
    for (let l = 1; l < 10; l++) expect(touchMeterSpeed(l + 1)).toBeLessThanOrEqual(touchMeterSpeed(l));
  });

  it("vision lengthens the putting line from 40% to all of it", () => {
    expect(visionShare(1)).toBe(0.4);
    expect(visionShare(5)).toBe(1);
  });
});
