import { Terrain, buildCourse, generateCourse, type BiomeId } from "@pgajam/engine";
import { describe, expect, it } from "vitest";
import { CLEAR, placeLandmarks, playLines, type Landmark } from "./landmarks";

const SEEDS = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot"];
const BIOMES: BiomeId[] = ["parkland", "links", "desert"];

function distanceToLine(l: Landmark, line: readonly { x: number; z: number }[]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((l.x - a.x) * dx + (l.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(l.x - (a.x + dx * t), l.z - (a.z + dz * t)));
  }
  return best;
}

describe("landmarks", () => {
  const all: { biome: BiomeId; loop: number; terrain: Terrain; marks: Landmark[] }[] = [];
  for (const seed of SEEDS) {
    for (const biome of BIOMES) {
      generateCourse(seed, biome).loops.forEach((loop, i) => {
        const terrain = new Terrain(buildCourse(loop.spec));
        all.push({ biome, loop: i, terrain, marks: placeLandmarks(terrain) });
      });
    }
  }

  it("are placed the same way every time", () => {
    for (const { terrain, marks } of all.slice(0, 6)) expect(placeLandmarks(terrain)).toEqual(marks);
  });

  it("never stand in a hole's line of play", () => {
    for (const { terrain, marks } of all) {
      const lines = playLines(terrain.course);
      for (const m of marks) {
        if (m.y !== null) continue;
        lines.forEach((line, i) => {
          const own = (m.kind === "clubhouse" || m.kind === "shack" || m.kind === "shelter") && Math.hypot(terrain.course.holes[i]!.tee.x - m.x, terrain.course.holes[i]!.tee.z - m.z) < 90;
          if (m.kind === "gator") expect(distanceToLine(m, line)).toBeGreaterThan(14);
          else if (own) expect(distanceToLine(m, line)).toBeGreaterThan(m.clear + 7);
          else expect(distanceToLine(m, line)).toBeGreaterThan(CLEAR + m.clear - 0.5);
        });
      }
    }
  });

  it("give nearly every first loop its clubhouse and starter's hut, and each loop its skyline", () => {
    const first = all.filter((c) => c.loop === 0);
    const clubhouses = first.filter((c) => c.marks.some((m) => m.kind === "clubhouse")).length;
    const huts = first.filter((c) => c.marks.some((m) => m.kind === "shack")).length;
    expect(clubhouses / first.length).toBeGreaterThanOrEqual(0.8);
    expect(huts / first.length).toBeGreaterThanOrEqual(0.8);
    const skyline = all.filter((c) => c.marks.some((m) => ["windmill", "castle", "lighthouse", "ufo", "ptero"].includes(m.kind))).length;
    expect(skyline / all.length).toBeGreaterThanOrEqual(0.8);
  });
});
