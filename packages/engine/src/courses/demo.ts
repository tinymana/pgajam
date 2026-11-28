import { Terrain } from "../course";
import { buildCourse, type CourseSpec } from "../courseBuilder";

/**
 * "Mana Springs" — the hand-authored three-hole loop used for the Phase 1
 * playable demo. A par 4 with a guarded green, a par 3 over water, and a
 * double-dogleg par 5: between them they use every surface and hazard.
 */
export const DEMO_COURSE_SPEC: CourseSpec = {
  id: "mana-springs-v1",
  name: "Mana Springs",
  seed: "mana-springs",
  originX: 0,
  originZ: 60,
  width: 600,
  depth: 580,
  reliefBroad: 9,
  reliefFine: 0.9,
  treeCount: 520,
  ponds: [
    { x: 121, z: 276, rx: 15, rz: 11 },
    { x: 300, z: 174, rx: 30, rz: 19 },
    { x: 329, z: 498, rx: 14, rz: 12 },
  ],
  holes: [
    {
      // 1 — par 4, gentle dogleg right. Bunker at driver distance, pond short-left of the green.
      par: 4,
      path: [
        { x: 120, z: 560 },
        { x: 108, z: 385 },
        { x: 160, z: 232 },
      ],
      fairwayWidth: 34,
      fairwayStart: 45,
      green: { rx: 15, rz: 13, slopeX: -0.012, slopeZ: 0.016, pinDX: 4, pinDZ: -3 },
      bunkers: [
        { x: 136, z: 338, r: 8 },
        { x: 142, z: 331, r: 6 },
        { x: 181, z: 226, r: 7 },
      ],
    },
    {
      // 2 — par 3, all carry over the lake to a two-tier green.
      par: 3,
      path: [
        { x: 230, z: 200 },
        { x: 372, z: 150 },
      ],
      fairwayWidth: 26,
      fairwayStart: 104,
      green: { rx: 16, rz: 14, slopeX: 0.008, slopeZ: 0.012, tierHeight: 0.32, tierDirX: 0.94, tierDirZ: -0.34, pinDX: -5, pinDZ: 2 },
      bunkers: [
        { x: 392, z: 141, r: 7 },
        { x: 379, z: 171, r: 6 },
      ],
    },
    {
      // 3 — par 5, double dogleg. Bunkers pinch both corners; a pond guards the lay-up.
      par: 5,
      path: [
        { x: 450, z: 130 },
        { x: 470, z: 330 },
        { x: 400, z: 470 },
        { x: 330, z: 560 },
      ],
      fairwayWidth: 36,
      fairwayStart: 50,
      green: { rx: 17, rz: 14, slopeX: 0.014, slopeZ: -0.01, tierHeight: 0.28, tierDirX: 0.6, tierDirZ: 0.8, pinDX: -4, pinDZ: 4 },
      bunkers: [
        { x: 495, z: 322, r: 9 },
        { x: 440, z: 432, r: 8 },
        { x: 352, z: 572, r: 7 },
        { x: 312, z: 546, r: 6 },
      ],
    },
  ],
};

let cached: Terrain | undefined;

/** The demo course, built once. Building is deterministic, so client and server get identical data. */
export function demoCourse(): Terrain {
  cached ??= new Terrain(buildCourse(DEMO_COURSE_SPEC));
  return cached;
}
