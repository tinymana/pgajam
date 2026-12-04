import { describe, expect, it } from "vitest";
import { CLUBS } from "../src/clubs";
import { SURFACE } from "../src/course";
import { puttingLayout, puttingTerrain } from "../src/courses/putting";
import { bearingCdeg } from "../src/bot";
import { simulateShot } from "../src/shot";

const FOOT = 0.3048;
const putter = CLUBS.find((club) => club.putter)!;

/** The best a golfer could do from a spot: every aim and power tried, nearest finish (0 if one holes it). */
function bestFrom(week: number, feet: number, angle: number): { holed: number; tries: number } {
  const terrain = puttingTerrain(week);
  const pin = terrain.course.holes[0]!.pin;
  const ball = { x: pin.x + Math.cos(angle) * feet * FOOT, z: pin.z + Math.sin(angle) * feet * FOOT };
  if (terrain.surface(ball.x, ball.z) !== SURFACE.GREEN) return { holed: -1, tries: 0 };
  const base = bearingCdeg(ball, pin);
  let holed = 0;
  let tries = 0;
  for (let a = -300; a <= 300; a += 15) {
    for (let p = 80; p <= 1000; p += 12) {
      tries++;
      const r = simulateShot(terrain, { ball, pin, env: { airDensity: 1.225, windX: 0, windZ: 0 }, carryBonus: 0, seed: 1 }, { clubId: putter.id, aimCdeg: (base + a + 36000) % 36000, powerMil: p, pathCdeg: 0, faceCdeg: 0, strikeMil: 1000, shotType: "putt" });
      if (r.outcome === "holed") holed++;
    }
  }
  return { holed, tries };
}

describe("the Long Putt green", () => {
  it("is giant, the same all week, new each week", () => {
    expect(puttingLayout(2969)).toEqual(puttingLayout(2969));
    expect(puttingLayout(2969).spec.holes[0]!.green).not.toEqual(puttingLayout(2970).spec.holes[0]!.green);
    for (const week of [2969, 2970, 2971]) {
      const terrain = puttingTerrain(week);
      const pin = terrain.course.holes[0]!.pin;
      expect(terrain.surface(pin.x, pin.z)).toBe(SURFACE.GREEN);
      // There is green at least 120 ft from the cup in some direction.
      let far = 0;
      for (let k = 0; k < 36; k++) {
        for (let feet = 20; feet < 260; feet += 5) {
          const a = (k / 36) * Math.PI * 2;
          if (terrain.surface(pin.x + Math.cos(a) * feet * FOOT, pin.z + Math.sin(a) * feet * FOOT) === SURFACE.GREEN) far = Math.max(far, feet);
        }
      }
      expect(far).toBeGreaterThan(120);
    }
  });

  it("long putts are makable: holes from 30, 60 and 90 ft", () => {
    const out: string[] = [];
    for (const feet of [30, 60, 90]) {
      let holed = 0;
      for (let k = 0; k < 2; k++) {
        const r = bestFrom(2969, feet, (k / 2) * Math.PI * 2 + 0.3);
        if (r.holed > 0) holed++;
        out.push(`${feet}ft@${k}: ${r.holed}/${r.tries}`);
      }
      expect(holed, out.join(" ")).toBeGreaterThan(0);
    }
    console.log(out.join(" "));
  }, 300_000);
});
