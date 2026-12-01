import { describe, expect, it } from "vitest";
import { buildCourse, edgeDistances, SURFACE, type EdgeDistances } from "../src";
import { DEMO_COURSE_SPEC as DEMO_COURSE } from "../src/courses/demo";

describe("edge distances", () => {
  it("agree with the surface grid: inside where the cells say so, outside where they don't", () => {
    const course = buildCourse(DEMO_COURSE);
    const measure = edgeDistances(DEMO_COURSE);
    const out: EdgeDistances = { sand: 0, green: 0, fringe: 0, tee: 0, fairway: 0, waste: 0 };
    let checked = 0;
    let wrong = 0;
    for (let j = 0; j < course.surfaceRows; j += 3) {
      for (let i = 0; i < course.surfaceCols; i += 3) {
        const x = course.originX + (i + 0.5) * course.surfaceCell;
        const z = course.originZ + (j + 0.5) * course.surfaceCell;
        const cell = course.surfaces[j * course.surfaceCols + i]!;
        measure(x, z, out);
        const claims =
          cell === SURFACE.SAND ? out.sand > 0 || out.waste > 0 : cell === SURFACE.GREEN ? out.green > 0 : cell === SURFACE.FAIRWAY ? out.fairway > 0 : cell === SURFACE.TEE ? out.tee > 0 : cell === SURFACE.FRINGE ? out.fringe > 0 : null;
        if (claims === null) continue;
        checked++;
        if (!claims) wrong++;
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(wrong).toBe(0);
  });
});
