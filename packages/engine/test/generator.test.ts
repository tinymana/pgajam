import { describe, expect, it } from "vitest";
import { SURFACE, Terrain } from "../src/course";
import { buildCourse } from "../src/courseBuilder";
import { BIOMES, biomeForSeed, buildLoop, generateCourse, validateLoop, type BiomeId, type GeneratedCourse } from "../src/generator";
import { YARD } from "../src/units";

const courses: Record<BiomeId, GeneratedCourse> = {
  parkland: generateCourse("test-parkland", "parkland"),
  links: generateCourse("test-links", "links"),
  desert: generateCourse("test-desert", "desert"),
};

const share = (terrain: Terrain, surface: number): number => {
  let n = 0;
  for (const s of terrain.course.surfaces) if (s === surface) n++;
  return n / terrain.course.surfaces.length;
};

describe("course generation", () => {
  for (const biome of Object.keys(courses) as BiomeId[]) {
    const course = courses[biome];

    it(`${biome}: nine holes in three loops, par 36, sensible lengths`, () => {
      expect(course.loops).toHaveLength(3);
      expect(course.par).toBe(36);
      for (const loop of course.loops) {
        expect(loop.spec.holes.map((h) => h.par).sort()).toEqual([3, 4, 5]);
        expect(loop.par).toBe(12);
      }
      const yards = course.length / YARD;
      expect(yards).toBeGreaterThan(2800);
      expect(yards).toBeLessThan(3500);
      expect(course.difficulty).toBeGreaterThanOrEqual(1);
      expect(course.difficulty).toBeLessThanOrEqual(5);
      expect(course.name.split(" ")).toHaveLength(2);
    });

    it(`${biome}: every hole is the right length for its par, with tee on a tee box and pin on a green`, () => {
      course.loops.forEach((_, index) => {
        const terrain = buildLoop(course, index);
        for (const hole of terrain.course.holes) {
          const yards = hole.length / YARD;
          if (hole.par === 3) expect(yards).toBeGreaterThan(130);
          if (hole.par === 3) expect(yards).toBeLessThan(210);
          if (hole.par === 4) expect(yards).toBeGreaterThan(320);
          if (hole.par === 4) expect(yards).toBeLessThan(440);
          if (hole.par === 5) expect(yards).toBeGreaterThan(470);
          if (hole.par === 5) expect(yards).toBeLessThan(560);
          expect(terrain.surface(hole.tee.x, hole.tee.z)).toBe(SURFACE.TEE);
          expect(terrain.surface(hole.pin.x, hole.pin.z)).toBe(SURFACE.GREEN);
        }
      });
    });

    it(`${biome}: a course rebuilt from its stored description is identical and still passes validation`, () => {
      const loop = course.loops[0]!;
      const cached = buildLoop(course, 0);
      const rebuilt = new Terrain(buildCourse(loop.spec));
      expect(Array.from(rebuilt.course.heights)).toEqual(Array.from(cached.course.heights));
      expect(Array.from(rebuilt.course.surfaces)).toEqual(Array.from(cached.course.surfaces));
      expect(rebuilt.course.holes).toEqual(cached.course.holes);
      const report = validateLoop(rebuilt, BIOMES[biome]);
      expect(report.problems).toEqual([]);
      expect(report.scratch).toEqual(loop.scratch);
      expect(report.bogey).toEqual(loop.bogey);
    });

    it(`${biome}: both scripted golfers finish every hole`, () => {
      for (const loop of course.loops) {
        loop.spec.holes.forEach((hole, i) => {
          expect(loop.scratch[i]!).toBeLessThanOrEqual(hole.par + 1);
          expect(loop.bogey[i]!).toBeLessThanOrEqual(hole.par + 3);
        });
      }
    });
  }

  it("the same seed gives the same course; a different seed gives a different one", () => {
    const again = generateCourse("test-parkland", "parkland");
    expect(JSON.stringify(again)).toBe(JSON.stringify(courses.parkland));
    const other = generateCourse("test-parkland-2", "parkland");
    expect(JSON.stringify(other.loops[0]!.spec.holes)).not.toBe(JSON.stringify(courses.parkland.loops[0]!.spec.holes));
    // Two whole courses are generated here, which takes several seconds on a slow machine.
  }, 30_000);

  it("biomes play differently", () => {
    const parkland = buildLoop(courses.parkland, 0);
    const links = buildLoop(courses.links, 0);
    const desert = buildLoop(courses.desert, 0);
    // Parkland is tree-lined; links has no trees and no ponds but far more bunkers; desert is mostly sand.
    expect(parkland.course.trees.length).toBeGreaterThan(300);
    expect(links.course.trees.length).toBe(0);
    expect(links.course.ponds.length).toBe(0);
    const bunkers = (c: GeneratedCourse): number => c.loops.reduce((n, l) => n + l.spec.holes.reduce((m, h) => m + h.bunkers.length, 0), 0);
    expect(bunkers(courses.links)).toBeGreaterThan(bunkers(courses.parkland));
    expect(share(desert, SURFACE.SAND)).toBeGreaterThan(0.5);
    expect(share(parkland, SURFACE.SAND)).toBeLessThan(0.05);
    // Wind and air.
    expect(BIOMES.links.wind[0]).toBeGreaterThan(BIOMES.parkland.wind[0]);
    expect(BIOMES.desert.airDensity).toBeLessThan(BIOMES.parkland.airDensity);
  });

  it("a seed with no biome chosen always gets the same one", () => {
    expect(biomeForSeed("abc")).toBe(biomeForSeed("abc"));
    const seen = new Set(Array.from({ length: 40 }, (_, i) => biomeForSeed(`seed-${i}`)));
    expect(seen.size).toBe(3);
  });

  it("holes in a loop keep clear of one another", () => {
    for (const course of Object.values(courses)) {
      for (const loop of course.loops) {
        const greens = loop.spec.holes.map((h) => h.path[h.path.length - 1]!);
        for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(Math.hypot(greens[i]!.x - greens[j]!.x, greens[i]!.z - greens[j]!.z)).toBeGreaterThan(60);
      }
    }
  });
});
