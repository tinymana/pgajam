import { describe, expect, it } from "vitest";
import { SURFACE, pondNorm, pondReach } from "../src/course";
import { demoCourse } from "../src/courses/demo";

describe("ponds", () => {
  const terrain = demoCourse();
  const ponds = terrain.course.ponds;

  it("the demo course has water to test with", () => {
    expect(ponds.length).toBeGreaterThan(0);
  });

  it("never reach outside the ellipse they were placed with, and are never pinched shut", () => {
    for (const pond of ponds) {
      for (let i = 0; i < 360; i++) {
        const a = (i / 360) * Math.PI * 2;
        const reach = pondReach(pond, Math.cos(a), Math.sin(a));
        expect(reach).toBeLessThanOrEqual(1.0000001);
        expect(reach).toBeGreaterThanOrEqual(0.5999999);
      }
    }
  });

  it("are not plain ellipses", () => {
    for (const pond of ponds) {
      const reaches = Array.from({ length: 36 }, (_, i) => pondReach(pond, Math.cos(i / 5.73), Math.sin(i / 5.73)));
      expect(Math.max(...reaches) - Math.min(...reaches)).toBeGreaterThan(0.08);
    }
  });

  it("the water hazard, the bank and the water's surface agree", () => {
    for (const pond of ponds) {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const reach = pondReach(pond, Math.cos(a), Math.sin(a));
        const at = (share: number): [number, number] => [pond.x + Math.cos(a) * pond.rx * reach * share, pond.z + Math.sin(a) * pond.rz * reach * share];
        const [ix, iz] = at(0.8);
        const [ox, oz] = at(1.15);
        expect(pondNorm(ix, iz, pond)).toBeCloseTo(0.8, 5);
        expect(terrain.surface(ix, iz)).toBe(SURFACE.WATER);
        expect(terrain.height(ix, iz)).toBeLessThan(pond.level);
        expect(terrain.surface(ox, oz)).not.toBe(SURFACE.WATER);
        expect(terrain.height(ox, oz)).toBeGreaterThan(pond.level);
      }
    }
  });
});
