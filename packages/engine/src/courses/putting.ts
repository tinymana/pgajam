import { Terrain } from "../course";
import { buildCourse, type CourseSpec } from "../courseBuilder";
import { TAU, cos, sin } from "../dmath";
import { Rng } from "../rng";

/**
 * The Long Putt green (D-70): a giant green, a new one each week, for a game of HORSE. A golfer
 * picks any spot on it and putts; a holed putt scores its length, and to take the lead you must
 * hole a longer one.
 *
 * The green is about 80 × 70 m, about 260 × 230 ft, with a gentle tilt and one tier, so long putts
 * are makable but never simple. The cup is set for the week; everyone putts at the same one.
 */
const BIOMES = ["parkland", "links", "desert"] as const;

export interface PuttingLayout {
  readonly spec: CourseSpec;
  readonly week: number;
}

export function puttingLayout(week: number): PuttingLayout {
  const rng = Rng.fromString(`putting-green-${week}`);
  const biome = BIOMES[((week % 3) + 3) % 3]!;
  const centre = { x: 160, z: 150 };
  const rx = rng.range(40, 46);
  const rz = rng.range(34, 40);
  const angle = rng.range(0, TAU);
  // A tilt of 0.6–1.4% and one tier of 0.3–0.55 m: reads that matter, nothing unputtable.
  const tilt = rng.range(0.006, 0.014);
  const tierDir = rng.range(0, TAU);
  const bunkers: { x: number; z: number; r: number }[] = [];
  const around = rng.int(3, 5);
  for (let k = 0; k < around; k++) {
    // Round the edge, just off the green: for looks, and a warning not to hit it too hard.
    const a = (k / around) * TAU + rng.range(-0.4, 0.4);
    const r = rng.range(6, 10);
    bunkers.push({ x: centre.x + cos(a) * (rx + r + 6), z: centre.z + sin(a) * (rz + r + 6), r });
  }
  const spec: CourseSpec = {
    id: `putting-green-${week}`,
    name: "THE BIG GREEN",
    seed: `putting-green-${week}`,
    originX: 0,
    originZ: 0,
    width: 320,
    depth: 330,
    reliefBroad: 3,
    reliefFine: 0.5,
    treeCount: biome === "parkland" ? 90 : biome === "desert" ? 30 : 0,
    biome,
    ponds: [],
    holes: [
      {
        par: 3,
        // The tee is only there because every hole has one: the putt starts wherever the golfer picks.
        path: [
          { x: centre.x, z: centre.z + 150 },
          { x: centre.x, z: centre.z },
        ],
        fairwayWidth: 30,
        fairwayStart: 60,
        green: {
          rx,
          rz,
          slopeX: cos(angle) * tilt,
          slopeZ: sin(angle) * tilt,
          tierHeight: rng.range(0.3, 0.55),
          tierDirX: cos(tierDir),
          tierDirZ: sin(tierDir),
          pinDX: rng.range(-0.25, 0.25) * rx,
          pinDZ: rng.range(-0.25, 0.25) * rz,
        },
        bunkers,
      },
    ],
  };
  return { spec, week };
}

const built = new Map<number, Terrain>();

/** The week's giant green, built once. */
export function puttingTerrain(week: number): Terrain {
  let terrain = built.get(week);
  if (!terrain) {
    terrain = new Terrain(buildCourse(puttingLayout(week).spec));
    built.set(week, terrain);
  }
  return terrain;
}
