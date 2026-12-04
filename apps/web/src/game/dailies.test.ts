import { describe, expect, it } from "vitest";
import { DAILY_NAMES, DRIVE_ACE, driveScore, gustOf, puttCm, puttFeet, puttScore, rangeOf, weeklyWind } from "./dailies";

describe("daily challenges", () => {
  it("is down to the longest drive and the long putt (target practice is gone)", () => {
    expect(Object.keys(DAILY_NAMES).sort()).toEqual(["drive", "putt"]);
    expect(DAILY_NAMES.drive).toBe("LONGEST DRIVE");
  });

  it("longest drive: every yard on the fairway, nothing off it", () => {
    expect(driveScore(291.4, true)).toBe(291);
    expect(driveScore(325.6, true)).toBe(326);
    expect(driveScore(340, false)).toBe(0);
    expect(driveScore(-3, true)).toBe(0);
    // Nothing but an ace scores the ace.
    expect(driveScore(5000, true)).toBe(DRIVE_ACE - 1);
  });

  it("is played on this week's range, in a range's wind that gusts from try to try", () => {
    expect(rangeOf(2969)).toBe(2969 % 12);
    expect(rangeOf(2970)).not.toBe(rangeOf(2969));
    for (let week = 2960; week < 2972; week++) {
      expect(weeklyWind("drive", week).mph).toBeGreaterThanOrEqual(9);
      expect(weeklyWind("drive", week).mph).toBeLessThanOrEqual(30);
    }
    expect(gustOf("a")).toBe(gustOf("a"));
    for (const seed of ["a", "b", "c", "d"]) {
      expect(gustOf(seed)).toBeGreaterThanOrEqual(0.75);
      expect(gustOf(seed)).toBeLessThanOrEqual(1.4);
    }
  });

  it("the wind is the same all week for everyone, and differs by challenge and week", () => {
    expect(weeklyWind("drive", 10)).toEqual(weeklyWind("drive", 10));
    expect(weeklyWind("putt", 10)).not.toEqual(weeklyWind("drive", 10));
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
