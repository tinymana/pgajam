import { describe, expect, it } from "vitest";
import { demoCourse } from "../src/courses/demo";
import { simulateShot, type ShotContext, type ShotInput } from "../src/index";
import { TUNING } from "../src/tuning";

/**
 * The flagstick. Shots are played straight at the pin from a few yards off the green with a range
 * of powers and lines, so that some of them meet the stick on the fly and some on the roll.
 */
describe("flagstick", () => {
  const terrain = demoCourse();
  const hole = terrain.course.holes[0]!;
  const pin = hole.pin;
  const ball = { x: pin.x, z: pin.z + 22 };
  const env = { airDensity: 1.2, windX: 0, windZ: 0 };
  const ctx: ShotContext = { ball, pin, env, carryBonus: 0, seed: 7 };
  const away: ShotContext = { ...ctx, pin: { x: pin.x + 500, z: pin.z } };
  const shots: ShotInput[] = [];
  for (const clubId of ["sw", "pw", "9i"]) for (let power = 150; power <= 700; power += 25) for (let aim = -40; aim <= 40; aim += 8) shots.push({ clubId, aimCdeg: aim, powerMil: power, pathCdeg: 0, faceCdeg: 0, strikeMil: 1000, shotType: "full" });
  const results = shots.map((input) => ({ input, result: simulateShot(terrain, ctx, input) }));
  const struck = results.filter(({ result }) => result.events.some((e) => e.type === "pin"));

  it("is struck by some of the shots played at it", () => {
    expect(struck.length).toBeGreaterThan(3);
  });

  it("is struck at the stick, below its top, and only once a shot", () => {
    const g = TUNING.ground;
    for (const { result } of struck) {
      const hits = result.events.filter((e) => e.type === "pin");
      expect(hits).toHaveLength(1);
      const hit = hits[0]!;
      expect(Math.hypot(hit.x - pin.x, hit.z - pin.z)).toBeLessThanOrEqual(g.pinRadius + 1e-6);
      expect(hit.y - terrain.height(pin.x, pin.z)).toBeLessThanOrEqual(g.pinHeight + 0.05);
    }
  });

  it("stops a ball that would have run on: struck shots finish nearer the hole than the same shot with no stick", () => {
    let nearer = 0;
    for (const { input, result } of struck) {
      const free = simulateShot(terrain, away, input);
      const withStick = result.outcome === "holed" ? 0 : Math.hypot(result.final.x - pin.x, result.final.z - pin.z);
      const without = Math.hypot(free.final.x - pin.x, free.final.z - pin.z);
      if (withStick < without) nearer++;
    }
    expect(nearer / struck.length).toBeGreaterThan(0.7);
  });

  it("keeps time running forward through a strike, and gives the same answer every time", () => {
    for (const { input, result } of struck) {
      for (let i = 4; i < result.samples.length; i += 4) expect(result.samples[i]!).toBeGreaterThanOrEqual(result.samples[i - 4]!);
      expect(Array.from(simulateShot(terrain, ctx, input).samples)).toEqual(Array.from(result.samples));
    }
  });

  it("is out of the hole for a putt", () => {
    for (let power = 100; power <= 1000; power += 50) {
      const putt = simulateShot(terrain, { ...ctx, ball: { x: pin.x, z: pin.z + 3 } }, { clubId: "pt", aimCdeg: 0, powerMil: power, pathCdeg: 0, faceCdeg: 0, strikeMil: 1000, shotType: "putt" });
      expect(putt.events.some((e) => e.type === "pin")).toBe(false);
    }
  });
});
