import { describe, expect, it } from "vitest";
import { careerFrom } from "./career";
import { STARTER_BUILD, buildOf, lieRelief, nextPointAt, pointsEarned, pointsLeft, pointsSpent, powerCarry, shapeSwing, shapingScale, skillNote, storedBuild } from "./skills";

describe("skills", () => {
  it("everyone starts on 1 in each skill with 3 points to spend", () => {
    const build = buildOf(careerFrom(null).skills);
    expect(build).toEqual(STARTER_BUILD);
    expect(pointsLeft(build, 0)).toBe(3);
  });

  it("a point comes with every 1,500 rep earned", () => {
    expect(pointsEarned(1499)).toBe(3);
    expect(pointsEarned(1500)).toBe(4);
    expect(pointsEarned(4600)).toBe(6);
    expect(nextPointAt(0)).toBe(1500);
    expect(nextPointAt(1500)).toBe(3000);
  });

  it("reads stored builds safely", () => {
    expect(buildOf([10, 0, 99, "x", 3.4])).toEqual({ power: 10, accuracy: 1, ballControl: 10, recovery: 1, putting: 3, consistency: 1 });
    const build = { ...STARTER_BUILD, power: 4, putting: 2 };
    expect(buildOf(storedBuild(build))).toEqual(build);
    expect(pointsSpent(build)).toBe(4);
    expect(pointsLeft(build, 0)).toBe(0);
  });

  it("level 1 changes nothing: a golfer with no points spent hits the shots they always did", () => {
    const swing = { powerMil: 870, pathCdeg: 230, faceCdeg: -410, strikeMil: 720 };
    expect(shapeSwing(swing, STARTER_BUILD, false)).toEqual(swing);
    expect(shapeSwing(swing, STARTER_BUILD, true)).toEqual(swing);
    expect(powerCarry(STARTER_BUILD, 200)).toBe(0);
    expect(lieRelief(STARTER_BUILD)).toBe(0);
    expect(shapingScale(STARTER_BUILD)).toBe(1);
  });

  it("level 10 gives the numbers on the card", () => {
    const top = { power: 10, accuracy: 10, ballControl: 10, recovery: 10, putting: 10, consistency: 10 };
    expect(powerCarry(top, 200)).toBeCloseTo(16);
    expect(lieRelief(top)).toBe(400);
    expect(shapingScale(top)).toBeCloseTo(1.4);
    const swing = { powerMil: 1000, pathCdeg: 200, faceCdeg: -400, strikeMil: 600 };
    expect(shapeSwing(swing, top, false)).toEqual({ powerMil: 1000, pathCdeg: 140, faceCdeg: -280, strikeMil: 740 });
    expect(shapeSwing(swing, top, true)).toEqual({ powerMil: 1000, pathCdeg: 130, faceCdeg: -260, strikeMil: 740 });
    // Accuracy only straightens full shots, and Putting only putts.
    expect(shapeSwing(swing, { ...STARTER_BUILD, putting: 10 }, false).pathCdeg).toBe(200);
    expect(shapeSwing(swing, { ...STARTER_BUILD, accuracy: 10 }, true).pathCdeg).toBe(200);
    expect(skillNote("power", 10)).toBe("+8.0% CARRY");
    expect(skillNote("recovery", 10)).toBe("40% LESS LOST FROM ROUGH AND SAND");
  });
});
