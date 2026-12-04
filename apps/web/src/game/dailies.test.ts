import { describe, expect, it } from "vitest";
import { DAILY_NAMES, DRIVE_ACE, driveScore, gustOf, puttScore, puttShown, rangeOf, weeklyWind } from "./dailies";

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

  it("long putt: a holed putt scores its length in tenths of a foot, a miss nothing", () => {
    expect(puttScore(50.14, true)).toBe(501);
    expect(puttScore(50.16, true)).toBe(502);
    expect(puttScore(80, false)).toBe(0);
    expect(puttShown(501)).toBe("50.1 FT");
    expect(puttShown(0)).toBe("MISSED");
    expect(weeklyWind("putt", 4).mph).toBe(0);
  });
});
