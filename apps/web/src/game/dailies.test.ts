import { describe, expect, it } from "vitest";
import { TARGET_BEST, TARGET_SHOTS, driveScore, puttCm, puttFeet, puttScore, targetOf, targetPoints, weeklyWind } from "./dailies";

describe("daily challenges", () => {
  it("target practice: nine balls, three at each target, scored by ring", () => {
    expect(TARGET_SHOTS).toBe(9);
    expect([0, 2, 3, 5, 6, 8].map(targetOf)).toEqual([0, 0, 1, 1, 2, 2]);
    expect([0, 2.5, 2.6, 6, 11.9, 12.1].map(targetPoints)).toEqual([50, 50, 25, 25, 10, 0]);
    expect(TARGET_BEST).toBe(450);
  });

  it("bullseye drive: yards plus the ring, nothing off the fairway and out of the rings", () => {
    expect(driveScore(291.4, 3, true)).toBe(341);
    expect(driveScore(270, 20, true)).toBe(280);
    expect(driveScore(305, 40, true)).toBe(305);
    expect(driveScore(305, 40, false)).toBe(0);
    // In the outer ring but on the edge of the rough still counts.
    expect(driveScore(282, 24, false)).toBe(292);
  });

  it("the wind is the same all week for everyone, and differs by challenge and week", () => {
    expect(weeklyWind("targets", 10)).toEqual(weeklyWind("targets", 10));
    expect(weeklyWind("targets", 10)).not.toEqual(weeklyWind("drive", 10));
    expect(weeklyWind("drive", 10)).not.toEqual(weeklyWind("drive", 11));
  });

  it("long putt: nearest the cup scores highest, holed best of all", () => {
    expect(puttScore(0)).toBe(3000);
    expect(puttScore(45.6)).toBe(2954);
    expect(puttScore(5000)).toBe(0);
    expect(puttCm(puttScore(120))).toBe(120);
    for (let week = 0; week < 20; week++) {
      expect(puttFeet(week)).toBeGreaterThanOrEqual(35);
      expect(puttFeet(week)).toBeLessThan(65);
    }
    expect(weeklyWind("putt", 4).mph).toBe(0);
  });
});
