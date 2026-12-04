import { Terrain } from "../course";
import { buildCourse, type CourseSpec, type Landform } from "../courseBuilder";
import { hypot } from "../dmath";
import { Rng } from "../rng";

/**
 * The driving ranges for the Longest Drive daily (D-68): twelve of them, one a week in turn.
 *
 * Each is one hole built for distance:
 * - a tight fairway framed by bunkers through the driving zone;
 * - a giant hill across the fairway. Clear its crest and the long back slope runs the ball on for
 *   extra yards;
 * - an obstacle course down that slope: pot bunkers in the fairway, mounds that kick the ball
 *   aside, and on some ranges a pond beside the green;
 * - a green in the valley 306–330 yards out: miss every hazard with a near-perfect drive and the
 *   cup is there for a hole in one.
 *
 * Every range is played from the bottom of its map toward smaller z. A range is the same for
 * everyone: it comes from its number alone.
 */
export const RANGE_COUNT = 12;

export const RANGE_NAMES = [
  "THE LAUNCH PAD",
  "KING OF THE HILL",
  "THE SKI JUMP",
  "DEVIL'S DROP",
  "THE ROLLERCOASTER",
  "THE GAUNTLET",
  "THUNDER RIDGE",
  "MOONSHOT MESA",
  "CANNONBALL RUN",
  "THE WIND TUNNEL",
  "THE SLINGSHOT",
  "BIG BERTHA",
] as const;

const BIOME_OF = ["parkland", "links", "desert"] as const;

/** Where a range's tee is, and how far it is from there to the hill's crest. */
export interface RangeLayout {
  readonly spec: CourseSpec;
  readonly name: string;
  readonly tee: { x: number; z: number };
  /** Metres from the tee to the crest of the hill. */
  readonly crest: number;
  readonly hillHeight: number;
  /** This range's usual wind, mph: the weekly wind is drawn around it (the Wind Tunnel blows hardest). */
  readonly wind: number;
}

const WIDTH = 320;
const DEPTH = 520;

/** Which range a week plays (weeks as weekOf counts them). */
export const rangeOfWeek = (week: number): number => ((week % RANGE_COUNT) + RANGE_COUNT) % RANGE_COUNT;

export function rangeLayout(index: number): RangeLayout {
  const i = ((index % RANGE_COUNT) + RANGE_COUNT) % RANGE_COUNT;
  const rng = Rng.fromString(`driving-range-${i}`);
  const biome = BIOME_OF[i % 3]!;
  const cx = WIDTH / 2;
  const tee = { x: cx, z: DEPTH - 40 };
  // The green sits in the valley 280–302 m (306–330 yards) out, at the end of the obstacle course:
  // only a near-perfect drive that misses everything reaches it, and the cup is there for an ace.
  // A gentle wander down the range, so no two look alike from the tee.
  const greenAt = rng.range(280, 302);
  const bendA = rng.range(-14, 14);
  const bendB = rng.range(-18, 18);
  const path = [tee, { x: cx + bendA, z: tee.z - 150 }, { x: cx + bendB, z: tee.z - greenAt }];
  const fairwayWidth = rng.range(24, 33);

  const along = (d: number, side = 0): { x: number; z: number } => {
    // A point d metres down the route from the tee, `side` metres to its right (looking down the range).
    const a = path[0]!;
    const b = path[1]!;
    const c = path[2]!;
    const ab = hypot(b.x - a.x, b.z - a.z);
    const [p, q, t] = d <= ab ? [a, b, d / ab] : [b, c, (d - ab) / hypot(c.x - b.x, c.z - b.z)];
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const len = hypot(dx, dz) || 1;
    // Facing along (dx, dz), right is (-dz, dx) / len.
    return { x: p.x + dx * t + (-dz / len) * side, z: p.z + dz * t + (dx / len) * side };
  };
  // The hill: a ridge across the range, its crest 130–175 m out (a good drive, carrying about
  // 210 m, clears it), 14–22 m above the tee. Beyond it a long, even slope runs down about 25% to
  // the valley, reaching the bottom 20 m short of the green; the range stays down there. The roll
  // physics are left as they are: on fairway the ball slows at 0.2 g plus drag, and the slope
  // (5/7 g sin θ) takes most of that away, so a drive that lands on it runs on much further.
  const crest = rng.range(130, 175);
  const hillHeight = rng.range(14, 22);
  const slope = greenAt - 20 - crest;
  const drop = Math.max(4, rng.range(0.23, 0.27) * 0.85 * slope - hillHeight);
  const top = along(crest);
  const landforms: Landform[] = [{ x: cx, z: top.z, rx: 600, rzPlus: rng.range(50, 75), rzMinus: slope, height: hillHeight, shape: "ramp", drop }];

  // Bunkers framing the driving zone up to the crest, in turn left and right, eating into the fairway's edge.
  const bunkers: { x: number; z: number; r: number }[] = [];
  let side = rng.next() < 0.5 ? 1 : -1;
  for (let d = 110; d <= crest + 20; d += rng.range(22, 32)) {
    const r = rng.range(5, 8);
    bunkers.push({ ...along(d, side * (fairwayWidth / 2 + r * 0.45)), r });
    side = -side;
  }
  // The obstacle course down the slope: pot bunkers in the fairway (off the middle line in turn,
  // so a straight drive has a way through, but not always) and mounds that throw the ball about.
  const pots = rng.int(2, 4);
  for (let k = 0; k < pots; k++) bunkers.push({ ...along(crest + rng.range(45, slope - 5), (k % 2 ? 1 : -1) * rng.range(0.1, 0.38) * fairwayWidth), r: rng.range(2.6, 3.8) });
  const mounds = rng.int(3, 6);
  for (let k = 0; k < mounds; k++) {
    const at = along(crest + rng.range(35, slope), rng.range(-0.55, 0.55) * fairwayWidth);
    const r = rng.range(6, 11);
    landforms.push({ x: at.x, z: at.z, rx: r, rzPlus: r, rzMinus: r, height: rng.range(1.3, 2.8) });
  }
  // Half the ranges have a pond guarding the green from one side, so there is a way past.
  const ponds: { x: number; z: number; rx: number; rz: number }[] = [];
  if (rng.next() < 0.5) {
    const rx = rng.range(14, 22);
    const at = along(greenAt - rng.range(15, 35), (rng.next() < 0.5 ? -1 : 1) * (fairwayWidth * 0.5 + rx * 0.55));
    ponds.push({ x: at.x, z: at.z, rx, rz: rng.range(9, 14) });
  }

  const spec: CourseSpec = {
    id: `driving-range-${i}`,
    name: RANGE_NAMES[i]!,
    seed: `driving-range-${i}`,
    originX: 0,
    originZ: 0,
    width: WIDTH,
    depth: DEPTH,
    reliefBroad: biome === "desert" ? 7 : biome === "links" ? 4 : 5,
    reliefFine: biome === "links" ? 1.4 : 0.7,
    treeCount: biome === "parkland" ? 220 : biome === "desert" ? 60 : 0,
    biome,
    ...(biome === "desert" ? { wasteBeyond: 24 } : {}),
    ponds,
    landforms,
    holes: [
      {
        par: 4,
        path,
        fairwayWidth,
        fairwayStart: 30,
        green: { rx: 16, rz: 14, slopeX: rng.range(-0.01, 0.01), slopeZ: 0.012, pinDX: rng.range(-4, 4), pinDZ: rng.range(-3, 3) },
        bunkers,
      },
    ],
  };
  // The Wind Tunnel (9) blows hardest; the others 12–20 mph.
  const wind = i === 9 ? 24 : rng.range(12, 20);
  return { spec, name: RANGE_NAMES[i]!, tee, crest, hillHeight, wind };
}

const built = new Map<number, Terrain>();

/** A driving range's terrain, built once. */
export function rangeTerrain(index: number): Terrain {
  const i = ((index % RANGE_COUNT) + RANGE_COUNT) % RANGE_COUNT;
  let terrain = built.get(i);
  if (!terrain) {
    terrain = new Terrain(buildCourse(rangeLayout(i).spec));
    built.set(i, terrain);
  }
  return terrain;
}
