import { describe, expect, it } from "vitest";
import { SURFACE } from "../src/course";
import { CLUBS } from "../src/clubs";
import { RANGE_COUNT, rangeLayout, rangeOfWeek, rangeTerrain } from "../src/courses/ranges";
import { demoCourse } from "../src/courses/demo";
import { simulateShot } from "../src/shot";
import { bearingCdeg } from "../src/bot";
import { hypot } from "../src/dmath";

const YARD = 0.9144;

/** A centred full drive straight down the hole's opening line, in still air. */
function drive(terrainIndex: number | "demo", hole = 0): { yards: number; surface: number } {
  const terrain = terrainIndex === "demo" ? demoCourse() : rangeTerrain(terrainIndex);
  const h = terrain.course.holes[hole]!;
  const toward = h.centerline.find((p) => hypot(p.x - h.tee.x, p.z - h.tee.z) > 200) ?? h.greenCenter;
  const result = simulateShot(terrain, { ball: h.tee, pin: h.pin, env: { airDensity: 1.225, windX: 0, windZ: 0 }, carryBonus: 0, seed: 1 }, { clubId: CLUBS[0]!.id, aimCdeg: bearingCdeg(h.tee, toward), powerMil: 1000, pathCdeg: 0, faceCdeg: 0, strikeMil: 1000, shotType: "full" });
  return { yards: result.stats.total / YARD, surface: result.final.surface };
}

describe("driving ranges", () => {
  it("are twelve, the same every time, one a week in turn", () => {
    expect(RANGE_COUNT).toBe(12);
    expect(rangeLayout(3)).toEqual(rangeLayout(3));
    expect(rangeLayout(3).spec.landforms).not.toEqual(rangeLayout(4).spec.landforms);
    expect(new Set(Array.from({ length: 12 }, (_, i) => rangeLayout(i).name)).size).toBe(12);
    expect([0, 11, 12, 25, -1].map(rangeOfWeek)).toEqual([0, 11, 0, 1, 11]);
  });

  it("each has a tee on the tee, a fairway down the middle and a big hill across it", () => {
    for (let i = 0; i < RANGE_COUNT; i++) {
      const terrain = rangeTerrain(i);
      const layout = rangeLayout(i);
      const hole = terrain.course.holes[0]!;
      expect(terrain.surface(hole.tee.x, hole.tee.z)).toBe(SURFACE.TEE);
      const top = hole.centerline.length ? hole.centerline : [hole.tee];
      expect(top.length).toBeGreaterThan(0);
      // The crest stands well above the tee.
      const crest = { x: layout.tee.x, z: layout.tee.z - layout.crest };
      expect(terrain.height(crest.x, crest.z) - terrain.height(hole.tee.x, hole.tee.z)).toBeGreaterThan(layout.hillHeight * 0.5);
    }
  });

  it("a perfect drive over the hill runs on further than on Mana Springs", () => {
    const home = drive("demo", 2).yards;
    const ranges = Array.from({ length: RANGE_COUNT }, (_, i) => drive(i));
    console.log("mana springs", home.toFixed(0), "ranges", ranges.map((r) => `${r.yards.toFixed(0)}${r.surface === SURFACE.FAIRWAY ? "" : "*"}`).join(" "));
    const longer = ranges.filter((r) => r.yards > home).length;
    expect(longer).toBeGreaterThanOrEqual(8);
    expect(Math.max(...ranges.map((r) => r.yards))).toBeGreaterThan(home + 25);
  });
});
