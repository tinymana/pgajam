import { planShot } from "./bot";
import { SURFACE, Terrain, distance, segmentDistance, type Point2 } from "./course";
import { buildCourse, type CourseSpec, type GreenSpec, type HoleSpec, type Landform } from "./courseBuilder";
import { cos, sin } from "./dmath";
import { Rng } from "./rng";
import { applyShot, startHole } from "./round";
import { simulateShot } from "./shot";
import type { Environment } from "./types";
import { DEGREE, YARD } from "./units";

/**
 * Procedural course generator.
 *
 * A course is nine holes in three three-hole loops, all derived from one seed.
 * Courses are designed, not scattered: each hole is routed first, hazards are
 * then placed where good and bad shots actually land, and every loop must
 * pass geometric checks and be played to completion by two scripted golfers
 * before it is accepted. Loops that fail are thrown away and redrawn.
 *
 * Generation is deterministic: the same seed, biome and generator version
 * always produce the same course, on any machine.
 */
export const GENERATOR_VERSION = "6";

export type BiomeId = "parkland" | "links" | "desert";

export interface Biome {
  readonly id: BiomeId;
  readonly name: string;
  readonly reliefBroad: number;
  readonly reliefFine: number;
  readonly treeCount: number;
  /** Ponds per loop, min and max. */
  readonly ponds: readonly [number, number];
  readonly fairwayWidth: readonly [number, number];
  readonly greensideBunkers: readonly [number, number];
  readonly fairwayBunkers: readonly [number, number];
  readonly bunkerRadius: readonly [number, number];
  readonly greenRadius: readonly [number, number];
  /** Wind range in mph. */
  readonly wind: readonly [number, number];
  /** kg/m³. */
  readonly airDensity: number;
  /** Desert waste: sand beyond this many metres from play. Undefined = rough everywhere. */
  readonly wasteBeyond: number | undefined;
}

export const BIOMES: Readonly<Record<BiomeId, Biome>> = {
  // Tree-lined, ponds in play, gentle breeze.
  parkland: {
    id: "parkland",
    name: "Parkland",
    reliefBroad: 13,
    reliefFine: 1.2,
    treeCount: 800,
    ponds: [2, 3],
    fairwayWidth: [27, 35],
    greensideBunkers: [2, 3],
    fairwayBunkers: [1, 2],
    bunkerRadius: [5.5, 8.5],
    greenRadius: [13, 17],
    wind: [4, 16],
    airDensity: 1.225,
    wasteBeyond: undefined,
  },
  // Treeless, rumpled ground, pot bunkers everywhere, and the wind always blows.
  links: {
    id: "links",
    name: "Links",
    reliefBroad: 8,
    reliefFine: 2.3,
    treeCount: 0,
    ponds: [0, 0],
    fairwayWidth: [31, 40],
    greensideBunkers: [3, 5],
    fairwayBunkers: [2, 4],
    bunkerRadius: [3.2, 5],
    greenRadius: [15, 19],
    wind: [10, 24],
    airDensity: 1.24,
    wasteBeyond: undefined,
  },
  // Ribbons of grass through sand. Miss by a lot and you are in the waste. Thin, dry air: the ball flies.
  desert: {
    id: "desert",
    name: "Desert",
    reliefBroad: 15,
    reliefFine: 0.9,
    treeCount: 230,
    ponds: [1, 1],
    fairwayWidth: [29, 37],
    greensideBunkers: [2, 3],
    fairwayBunkers: [1, 3],
    bunkerRadius: [6, 9],
    greenRadius: [13, 17],
    wind: [3, 14],
    airDensity: 1.09,
    wasteBeyond: 17,
  },
};

export interface LoopInfo {
  readonly spec: CourseSpec;
  readonly par: number;
  /** Total length in metres. */
  readonly length: number;
  /** Strokes taken by the scratch and the short-hitting scripted golfers when validating, per hole. */
  readonly scratch: readonly number[];
  readonly bogey: readonly number[];
  /** How many candidate loops were drawn before this one passed. */
  readonly attempts: number;
}

export interface GeneratedCourse {
  readonly formatVersion: 1;
  readonly id: string;
  readonly seed: string;
  readonly generatorVersion: string;
  readonly name: string;
  readonly biome: BiomeId;
  readonly loops: readonly LoopInfo[];
  readonly par: number;
  /** Total length in metres. */
  readonly length: number;
  /** 1 (gentle) to 5 (brutal), from hazards in play, length and how hard the wind can blow. */
  readonly difficulty: number;
}

const SIZE = 720; // each loop occupies a square of this many metres
const MARGIN = 55;
const dir = (bearing: number): Point2 => ({ x: sin(bearing), z: -cos(bearing) });
const add = (p: Point2, d: Point2, k: number): Point2 => ({ x: p.x + d.x * k, z: p.z + d.z * k });
const inside = (p: Point2, margin: number): boolean => p.x > margin && p.x < SIZE - margin && p.z > margin && p.z < SIZE - margin;

function pathLength(path: readonly Point2[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += distance(path[i - 1]!, path[i]!);
  return total;
}

/** Point and direction of travel a given distance along a path. */
function along(path: readonly Point2[], d: number): { p: Point2; heading: Point2 } {
  let left = d;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const len = distance(a, b);
    if (left <= len || i === path.length - 1) {
      const t = len > 0 ? Math.min(1, left / len) : 0;
      return { p: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, heading: { x: (b.x - a.x) / len, z: (b.z - a.z) / len } };
    }
    left -= len;
  }
  return { p: path[0]!, heading: { x: 0, z: -1 } };
}

function pathDistance(p: Point2, path: readonly Point2[]): number {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const { d } = segmentDistance(p, path[i - 1]!, path[i]!);
    if (d < best) best = d;
  }
  return best;
}

/**
 * True if two routes keep at least `gap` metres apart. `skip` ignores that much of the
 * start of `path` and of the end of `other`: a tee is meant to be beside the previous green.
 */
function clearOf(path: readonly Point2[], other: readonly Point2[], gap: number, skip = 0): boolean {
  const total = pathLength(path);
  const otherTotal = pathLength(other);
  const trimmed: Point2[] = [];
  for (let d = 0; d <= otherTotal - skip; d += 12) trimmed.push(along(other, d).p);
  if (trimmed.length < 2) return true;
  for (let d = skip; d <= total; d += 12) if (pathDistance(along(path, d).p, trimmed) < gap) return false;
  for (const p of trimmed) {
    // Compare against the part of `path` beyond the skipped start.
    let best = Infinity;
    for (let d = skip; d <= total; d += 12) {
      const q = along(path, d).p;
      const dist = Math.sqrt((q.x - p.x) * (q.x - p.x) + (q.z - p.z) * (q.z - p.z));
      if (dist < best) best = dist;
    }
    if (best < gap) return false;
  }
  return true;
}

const LENGTHS: Readonly<Record<number, readonly [number, number]>> = { 3: [125, 185], 4: [300, 395], 5: [440, 505] };
const PAR_ORDERS: readonly (readonly number[])[] = [
  [4, 3, 5],
  [4, 5, 3],
  [5, 3, 4],
  [5, 4, 3],
  [3, 4, 5],
  [3, 5, 4],
];

/** Route one hole from a tee: straight for a par 3, one bend for a par 4, two for a par 5. */
function routeHole(rng: Rng, tee: Point2, bearing: number, par: number): Point2[] {
  const [lo, hi] = LENGTHS[par]!;
  const length = rng.range(lo, hi);
  if (par === 3) return [tee, add(tee, dir(bearing), length)];
  if (par === 4) {
    const f = rng.range(0.55, 0.7);
    const bend = rng.range(14, 42) * DEGREE * (rng.next() < 0.5 ? -1 : 1);
    const corner = add(tee, dir(bearing), length * f);
    return [tee, corner, add(corner, dir(bearing + bend), length * (1 - f))];
  }
  const f1 = rng.range(0.42, 0.5);
  const f2 = rng.range(0.78, 0.86);
  const bend1 = rng.range(12, 34) * DEGREE * (rng.next() < 0.5 ? -1 : 1);
  const bend2 = rng.range(10, 30) * DEGREE * (rng.next() < 0.5 ? -1 : 1);
  const c1 = add(tee, dir(bearing), length * f1);
  const c2 = add(c1, dir(bearing + bend1), length * (f2 - f1));
  return [tee, c1, c2, add(c2, dir(bearing + bend1 + bend2), length * (1 - f2))];
}

/** Lay out three holes in a rough triangle so the loop comes back toward where it started. */
function routeLoop(rng: Rng): { pars: readonly number[]; paths: Point2[][] } | null {
  const pars = PAR_ORDERS[rng.int(0, PAR_ORDERS.length - 1)]!;
  // Start near an edge, heading inward.
  const edge = rng.int(0, 3);
  const t = rng.range(90, SIZE - 90);
  const inset = rng.range(70, 150);
  const start: Point2 = edge === 0 ? { x: t, z: SIZE - inset } : edge === 1 ? { x: inset, z: t } : edge === 2 ? { x: t, z: inset } : { x: SIZE - inset, z: t };
  const turn = rng.next() < 0.5 ? -1 : 1;
  let bearing = [0, 90, 180, 270][edge]! * DEGREE + rng.range(-35, 35) * DEGREE;
  let tee = start;
  const paths: Point2[][] = [];
  for (let h = 0; h < 3; h++) {
    let placed: Point2[] | null = null;
    for (let attempt = 0; attempt < 60 && !placed; attempt++) {
      // Wider and wider either side of the planned bearing until the hole fits (sharp doglegs need room).
      const spread = 18 + attempt * 0.8;
      const b = bearing + rng.range(-spread, spread) * DEGREE;
      const candidate = routeHole(rng, tee, b, pars[h]!);
      if (!candidate.every((p, i) => inside(p, i === 0 ? MARGIN - 10 : MARGIN))) continue;
      if (!paths.every((other, k) => clearOf(candidate, other, 64, k === paths.length - 1 ? 90 : 0))) continue;
      placed = candidate;
    }
    if (!placed) return null;
    paths.push(placed);
    // Walk to the next tee: a short stroll off the back or side of this green, toward the next hole.
    bearing += turn * rng.range(100, 140) * DEGREE;
    const green = placed[placed.length - 1]!;
    let next: Point2 | null = null;
    for (let attempt = 0; attempt < 40 && !next; attempt++) {
      const candidate = add(green, dir(bearing + rng.range(-70, 70) * DEGREE), rng.range(34, 48));
      if (inside(candidate, MARGIN - 10) && paths.every((other) => pathDistance(candidate, other) > 30)) next = candidate;
    }
    if (!next) return null;
    tee = next;
  }
  return { pars, paths };
}

/** Dress a routed hole: green, bunkers where shots land, fairway width. */
function designHole(rng: Rng, biome: Biome, path: Point2[], par: number): HoleSpec {
  const length = pathLength(path);
  const greenCenter = path[path.length - 1]!;
  const before = path[path.length - 2]!;
  const approachLen = distance(before, greenCenter);
  const approach: Point2 = { x: (greenCenter.x - before.x) / approachLen, z: (greenCenter.z - before.z) / approachLen };
  const side: Point2 = { x: -approach.z, z: approach.x };

  const rx = rng.range(biome.greenRadius[0], biome.greenRadius[1]);
  const rz = rng.range(biome.greenRadius[0], biome.greenRadius[1]);
  const pinAngle = rng.range(0, 360) * DEGREE;
  const pinRadius = rng.range(0.15, 0.5) * Math.min(rx, rz);
  const tiered = rng.next() < 0.65;
  // Every green tilts: between about 1% and 3.5% overall, never dead flat, so there is always a break to read.
  const tilt = (): number => (rng.next() < 0.5 ? -1 : 1) * rng.range(0.008, 0.024);
  const tierBearing = rng.range(0, 360) * DEGREE;
  const green: GreenSpec = {
    rx,
    rz,
    slopeX: tilt(),
    slopeZ: tilt(),
    pinDX: sin(pinAngle) * pinRadius,
    pinDZ: -cos(pinAngle) * pinRadius,
    ...(tiered ? { tierHeight: rng.range(0.18, 0.3), tierDirX: sin(tierBearing), tierDirZ: -cos(tierBearing) } : {}),
  };

  const bunkers: { x: number; z: number; r: number }[] = [];
  const radius = (): number => rng.range(biome.bunkerRadius[0], biome.bunkerRadius[1]);
  // Greenside: at the sides and back, leaving the front open so the hole can be played along the ground.
  const greenside = rng.int(biome.greensideBunkers[0], biome.greensideBunkers[1]);
  for (let i = 0; i < greenside; i++) {
    const r = radius();
    const angle = rng.range(55, 150) * DEGREE * (rng.next() < 0.5 ? -1 : 1); // measured from the approach line, behind the green = 180°
    const out = Math.max(rx, rz) + r + 1.5;
    // Direction: rotate "back toward the fairway" (-approach) by the angle.
    const back = { x: -approach.x, z: -approach.z };
    const c = cos(angle);
    const s = sin(angle);
    const d = { x: back.x * c - back.z * s, z: back.x * s + back.z * c };
    bunkers.push({ x: greenCenter.x + d.x * out, z: greenCenter.z + d.z * out, r });
  }
  const width = rng.range(biome.fairwayWidth[0], biome.fairwayWidth[1]);
  // Fairway: pinch the landing zones, where a drive (and on par 5s a second shot) comes down.
  if (par >= 4) {
    const count = rng.int(biome.fairwayBunkers[0], biome.fairwayBunkers[1]);
    const zones = par === 5 ? [rng.range(212, 248), rng.range(395, 430)] : [rng.range(212, 250)];
    for (let i = 0; i < count; i++) {
      const zone = zones[i % zones.length]! + (i >= zones.length ? rng.range(-22, 22) : 0);
      if (zone > length - Math.max(rx, rz) - 35) continue;
      const { p, heading } = along(path, zone);
      const r = radius();
      const normal = { x: -heading.z, z: heading.x };
      const lateral = (width / 2 + r * 0.45) * (rng.next() < 0.5 ? -1 : 1);
      bunkers.push({ x: p.x + normal.x * lateral, z: p.z + normal.z * lateral, r });
    }
  }
  // The inside of a dogleg: a bunker on the corner, for the drive that tries to cut it.
  if (par >= 4 && path.length >= 3 && rng.next() < 0.7) {
    const corner = path[1]!;
    const a = path[0]!;
    const b = path[2]!;
    const inA = { x: (a.x - corner.x) / (distance(a, corner) || 1), z: (a.z - corner.z) / (distance(a, corner) || 1) };
    const inB = { x: (b.x - corner.x) / (distance(b, corner) || 1), z: (b.z - corner.z) / (distance(b, corner) || 1) };
    const mid = { x: inA.x + inB.x, z: inA.z + inB.z };
    const m = Math.sqrt(mid.x * mid.x + mid.z * mid.z);
    if (m > 0.15 && distance(a, corner) > 200) {
      const r = radius();
      const out = width / 2 + r * 0.55;
      bunkers.push({ x: corner.x + (mid.x / m) * out, z: corner.z + (mid.z / m) * out, r });
    }
  }
  void side;
  return {
    par,
    path,
    fairwayWidth: par === 3 ? Math.min(width, 30) : width,
    fairwayStart: par === 3 ? Math.max(40, length - Math.max(rx, rz) - 32) : rng.range(42, 56),
    green,
    bunkers,
  };
}

/** Ponds: forced carries on par 3s, lateral trouble beside landing zones on longer holes. */
function placePonds(rng: Rng, biome: Biome, holes: HoleSpec[]): { x: number; z: number; rx: number; rz: number }[] {
  const ponds: { x: number; z: number; rx: number; rz: number }[] = [];
  const want = rng.int(biome.ponds[0], biome.ponds[1]);
  const order = [0, 1, 2].sort((a, b) => holes[a]!.par - holes[b]!.par); // par 3 first: the classic over-water short hole
  for (const h of order) {
    if (ponds.length >= want) break;
    const hole = holes[h]!;
    const length = pathLength(hole.path);
    for (let attempt = 0; attempt < 12; attempt++) {
      const r = rng.range(13, 22);
      let centre: Point2;
      if (hole.par === 3) {
        if (length < 150) break;
        const { p, heading } = along(hole.path, length * rng.range(0.42, 0.56));
        const normal = { x: -heading.z, z: heading.x };
        centre = add(p, normal, rng.range(-7, 7));
      } else {
        const { p, heading } = along(hole.path, rng.range(140, Math.min(300, length - 90)));
        const normal = { x: -heading.z, z: heading.x };
        centre = add(p, normal, (hole.fairwayWidth / 2 + r + rng.range(1, 7)) * (rng.next() < 0.5 ? -1 : 1));
      }
      if (!inside(centre, 40 + r)) continue;
      const tee = hole.path[0]!;
      const green = hole.path[hole.path.length - 1]!;
      if (distance(centre, tee) < r + 28) continue;
      if (distance(centre, green) < r + Math.max(hole.green.rx, hole.green.rz) + 10) continue;
      let clear = true;
      holes.forEach((other, k) => {
        if (k !== h && pathDistance(centre, other.path) < r + 30) clear = false;
        for (const b of other.bunkers) if (distance(centre, b) < r + b.r + 3) clear = false;
        if (distance(centre, other.path[0]!) < r + 20) clear = false;
      });
      for (const pond of ponds) if (distance(centre, pond) < r + pond.rx + 12) clear = false;
      if (!clear) continue;
      ponds.push({ x: centre.x, z: centre.z, rx: r, rz: r * rng.range(0.8, 1.15) });
      break;
    }
  }
  return ponds;
}

/**
 * The lie of the land round each hole, so a course has slopes to play: a raised tee for a drive
 * that hangs in the air, a green set up on a knoll or down in a bowl, mounds framing the landing
 * zones that kick a ball one way or the other, and bigger hills out of play to fill the view.
 * Links gets dunes instead: many small humps along every hole. Kept clear of ponds, greens and tees
 * (the builder grades those flat anyway), and never in the middle of a fairway.
 */
function shapeLand(rng: Rng, biome: Biome, holes: HoleSpec[], ponds: readonly { x: number; z: number; rx: number; rz: number }[]): Landform[] {
  const forms: Landform[] = [];
  const bell = (x: number, z: number, r: number, height: number, stretch = 1): Landform => ({ x, z, rx: r * stretch, rzPlus: r, rzMinus: r, height });
  const clearOfWater = (x: number, z: number, r: number): boolean => ponds.every((p) => distance({ x, z }, p) > r + Math.max(p.rx, p.rz) + 6);
  const clearOfPlay = (x: number, z: number, gap: number): boolean => holes.every((h) => pathDistance({ x, z }, h.path) > gap);
  const links = biome.id === "links";
  for (const hole of holes) {
    const length = pathLength(hole.path);
    const tee = hole.path[0]!;
    const green = hole.path[hole.path.length - 1]!;
    // A raised tee on most long holes: the drive starts above the fairway.
    if (hole.par >= 4 && rng.next() < (links ? 0.35 : 0.55)) {
      const r = rng.range(40, 55);
      if (clearOfWater(tee.x, tee.z, r)) forms.push(bell(tee.x, tee.z, r, rng.range(2.5, links ? 3.5 : 5.5)));
    }
    // The green: up on a knoll, down in a bowl, or as the land has it.
    const setting = rng.next();
    if (setting < 0.4) {
      const r = rng.range(30, 40);
      if (clearOfWater(green.x, green.z, r)) forms.push(bell(green.x, green.z, r, rng.range(2, 3.8)));
    } else if (setting < 0.62) {
      const r = rng.range(36, 46);
      if (clearOfWater(green.x, green.z, r)) forms.push(bell(green.x, green.z, r, -rng.range(1.6, 2.8)));
    }
    // Mounds framing the landing zones, their crowns just off the fairway so their slopes reach into it.
    const zones = hole.par === 5 ? [rng.range(200, 250), rng.range(380, 430)] : hole.par === 4 ? [rng.range(200, 250)] : [];
    for (const zone of zones) {
      if (zone > length - 60) continue;
      const { p, heading } = along(hole.path, zone);
      const normal = { x: -heading.z, z: heading.x };
      const count = links ? rng.int(2, 3) : rng.int(1, 2);
      for (let k = 0; k < count; k++) {
        const r = links ? rng.range(10, 15) : rng.range(16, 24);
        const sideOf = k === 0 ? (rng.next() < 0.5 ? -1 : 1) : -1 * (forms.length % 2 === 0 ? 1 : -1);
        const out = hole.fairwayWidth / 2 + r * 0.55;
        const shift = rng.range(-25, 25);
        const x = p.x + normal.x * out * sideOf + heading.x * shift;
        const z = p.z + normal.z * out * sideOf + heading.z * shift;
        if (!clearOfWater(x, z, r) || distance({ x, z }, green) < r + 30 || distance({ x, z }, tee) < r + 25) continue;
        if (hole.bunkers.some((b) => distance({ x, z }, b) < b.r + r * 0.6)) continue;
        forms.push(bell(x, z, r, links ? rng.range(1.2, 2.2) : rng.range(1.8, 3.2), rng.range(0.8, 1.3)));
      }
    }
    // Links: dunes all along the hole, either side of the fairway.
    if (links) {
      for (let d = 70; d < length - 50; d += rng.range(45, 70)) {
        const { p, heading } = along(hole.path, d);
        const normal = { x: -heading.z, z: heading.x };
        const r = rng.range(8, 13);
        const sideOf = rng.next() < 0.5 ? -1 : 1;
        const out = hole.fairwayWidth / 2 + r * rng.range(0.7, 1.4);
        const x = p.x + normal.x * out * sideOf;
        const z = p.z + normal.z * out * sideOf;
        if (hole.bunkers.some((b) => distance({ x, z }, b) < b.r + r * 0.6) || distance({ x, z }, green) < r + 25) continue;
        forms.push(bell(x, z, r, rng.range(1, 2), rng.range(0.7, 1.4)));
      }
    }
  }
  // Out of play, bigger hills to fill the view (and the woods to stand on).
  const hills = links ? 0 : rng.int(5, 8);
  for (let k = 0, tries = 0; k < hills && tries < 60; tries++) {
    // Broad and gentle (no steeper than about 1 in 5), so they read as rolling country, not walls.
    const r = rng.range(60, 110);
    const x = rng.range(r * 0.6, SIZE - r * 0.6);
    const z = rng.range(r * 0.6, SIZE - r * 0.6);
    if (!clearOfPlay(x, z, r * 0.6 + 40) || !clearOfWater(x, z, r)) continue;
    forms.push(bell(x, z, r, r * rng.range(0.08, biome.id === "desert" ? 0.13 : 0.11), rng.range(0.8, 1.3)));
    k++;
  }
  return forms;
}

export interface LoopReport {
  readonly ok: boolean;
  readonly problems: readonly string[];
  readonly scratch: readonly number[];
  readonly bogey: readonly number[];
}

/**
 * Checks that a built loop is fair and finishable. Geometric checks first
 * (cheap), then two scripted golfers play every hole in still air.
 */
export function validateLoop(terrain: Terrain, biome: Biome): LoopReport {
  const problems: string[] = [];
  const course = terrain.course;
  for (const hole of course.holes) {
    const n = hole.index + 1;
    if (terrain.surface(hole.tee.x, hole.tee.z) !== SURFACE.TEE) problems.push(`hole ${n}: tee is not on a tee box`);
    if (terrain.surface(hole.pin.x, hole.pin.z) !== SURFACE.GREEN) problems.push(`hole ${n}: pin is not on the green`);
    // The green must hold a ball: no slope steep enough that a putt can never stop.
    let steepest = 0;
    for (let dx = -20; dx <= 20; dx += 3) {
      for (let dz = -20; dz <= 20; dz += 3) {
        const x = hole.greenCenter.x + dx;
        const z = hole.greenCenter.z + dz;
        if (terrain.surface(x, z) !== SURFACE.GREEN) continue;
        terrain.gradient(x, z);
        const slope = Math.sqrt(terrain.gx * terrain.gx + terrain.gz * terrain.gz);
        if (slope > steepest) steepest = slope;
      }
    }
    if (steepest > 0.06) problems.push(`hole ${n}: green too steep (${Math.round(steepest * 100)}%)`);
    terrain.gradient(hole.pin.x, hole.pin.z);
    if (Math.sqrt(terrain.gx * terrain.gx + terrain.gz * terrain.gz) > 0.035) problems.push(`hole ${n}: pin on a slope`);
    // The route beyond the start of the fairway must be dry and mostly short grass.
    let samples = 0;
    let off = 0;
    let wet = 0;
    const length = hole.length;
    // Par 3s are allowed a carry; their fairway starts just short of the green.
    const from = hole.par === 3 ? length - 34 : 60;
    for (let d = from; d < length - 6; d += 6) {
      const p = alongCentre(hole.centerline, d);
      const s = terrain.surface(p.x, p.z);
      samples += 1;
      if (s === SURFACE.WATER) wet += 1;
      if (s !== SURFACE.FAIRWAY && s !== SURFACE.FRINGE && s !== SURFACE.GREEN) off += 1;
    }
    if (wet > 0) problems.push(`hole ${n}: water across the fairway`);
    if (samples > 0 && off / samples > 0.15) problems.push(`hole ${n}: route is not fairway (${off}/${samples})`);
  }
  if (problems.length > 0) return { ok: false, problems, scratch: [], bogey: [] };

  const env: Environment = { airDensity: biome.airDensity, windX: 0, windZ: 0 };
  const play = (powerCap: number): number[] =>
    course.holes.map((hole) => {
      let state = startHole(hole);
      for (let shot = 0; shot < 16 && !state.complete; shot++) {
        const input = planShot(terrain, hole, state.ball, env, shot + 1, powerCap);
        state = applyShot(state, simulateShot(terrain, { ball: state.ball, pin: hole.pin, env, carryBonus: 0, seed: shot + 1 }, input));
      }
      return state.pickedUp ? 99 : state.strokes;
    });
  const scratch = play(1);
  const bogey = play(0.82);
  course.holes.forEach((hole, i) => {
    if (scratch[i]! > hole.par + 1) problems.push(`hole ${i + 1}: scratch golfer took ${scratch[i]}`);
    if (bogey[i]! > hole.par + 3) problems.push(`hole ${i + 1}: short hitter took ${bogey[i]}`);
  });
  return { ok: problems.length === 0, problems, scratch, bogey };
}

function alongCentre(path: readonly Point2[], d: number): Point2 {
  return along(path, d).p;
}

const NAME_FIRST = ["Thunder", "Copper", "Silver", "Eagle", "Iron", "Whisper", "Cannon", "Lost", "Royal", "Burning", "Crooked", "Raven", "Golden", "Howling", "Painted", "Broken", "Wild", "Lucky", "Phantom", "Rattler"];
const NAME_SECOND: Readonly<Record<BiomeId, readonly string[]>> = {
  parkland: ["Oaks", "Hollow", "Meadows", "Pines", "Creek", "Glen", "Woods", "Springs", "Lake", "Grove"],
  links: ["Dunes", "Point", "Head", "Strand", "Bay", "Sands", "Cliffs", "Burn", "Harbour", "Shore"],
  desert: ["Mesa", "Canyon", "Arroyo", "Butte", "Gulch", "Ridge", "Wash", "Flats", "Springs", "Bluff"],
};

export function courseName(seed: string, biome: BiomeId): string {
  const rng = Rng.fromString(`${seed}/name`);
  return `${NAME_FIRST[rng.int(0, NAME_FIRST.length - 1)]} ${NAME_SECOND[biome][rng.int(0, NAME_SECOND[biome].length - 1)]}`;
}

/** The biome a seed gets when the player does not choose one. */
export function biomeForSeed(seed: string): BiomeId {
  const ids: BiomeId[] = ["parkland", "links", "desert"];
  return ids[Rng.fromString(`${seed}/biome`).int(0, 2)]!;
}

export interface GenerationStep {
  /** 0–2: which loop is being worked on. */
  readonly loop: number;
  readonly attempt: number;
  readonly stage: "routing" | "shaping" | "testing" | "accepted";
}

const MAX_ATTEMPTS = 80;

/** Why candidate loops were rejected during the most recent generation: reason → count. For tuning the generator. */
export const lastRejections = new Map<string, number>();
const reject = (reason: string): void => void lastRejections.set(reason, (lastRejections.get(reason) ?? 0) + 1);

/**
 * Generates a course step by step, yielding progress between the slow parts
 * so a caller can keep the screen alive. The final return value is the course.
 */
export function* generateCourseSteps(seed: string, biomeId: BiomeId = biomeForSeed(seed)): Generator<GenerationStep, GeneratedCourse, void> {
  const biome = BIOMES[biomeId];
  const name = courseName(seed, biomeId);
  const id = `${biomeId}-${seed}-g${GENERATOR_VERSION}`;
  const loops: LoopInfo[] = [];
  lastRejections.clear();

  for (let loop = 0; loop < 3; loop++) {
    let accepted: LoopInfo | null = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS && !accepted; attempt++) {
      yield { loop, attempt, stage: "routing" };
      const rng = Rng.fromString(`${seed}/loop${loop}/try${attempt}`);
      const routed = routeLoop(rng.stream("route"));
      if (!routed) {
        reject("could not route three holes");
        continue;
      }
      const design = rng.stream("design");
      const holes = routed.paths.map((path, i) => designHole(design, biome, path, routed.pars[i]!));
      const ponds = placePonds(rng.stream("ponds"), biome, holes);
      const spec: CourseSpec = {
        id: `${id}-loop${loop}`,
        name: `${name} · ${["Front", "Middle", "Back"][loop]} Three`,
        seed: `${seed}/loop${loop}/try${attempt}/terrain`,
        originX: 0,
        originZ: 0,
        width: SIZE,
        depth: SIZE,
        reliefBroad: biome.reliefBroad,
        reliefFine: biome.reliefFine,
        treeCount: biome.treeCount,
        holes,
        ponds,
        landforms: shapeLand(rng.stream("land"), biome, holes, ponds),
        biome: biomeId,
        ...(biome.wasteBeyond !== undefined ? { wasteBeyond: biome.wasteBeyond } : {}),
      };
      yield { loop, attempt, stage: "shaping" };
      let terrain = new Terrain(buildCourse(spec));
      // Repair: if a pin landed on a slope, move it to the flattest safe spot on that green.
      const repaired = repairPins(terrain, spec);
      if (repaired) terrain = new Terrain({ ...terrain.course, holes: terrain.course.holes.map((h, i) => ({ ...h, pin: repaired.pins[i]! })) });
      const finalSpec = repaired ? repaired.spec : spec;
      yield { loop, attempt, stage: "testing" };
      const report = validateLoop(terrain, biome);
      if (!report.ok) {
        for (const problem of report.problems) reject(problem.replace(/hole \d+: /, "").replace(/\(.*\)/, "").replace(/took \d+/, "took too many").trim());
        continue;
      }
      accepted = {
        spec: finalSpec,
        par: holes.reduce((sum, h) => sum + h.par, 0),
        length: terrain.course.holes.reduce((sum, h) => sum + h.length, 0),
        scratch: report.scratch,
        bogey: report.bogey,
        attempts: attempt + 1,
      };
      loopCache.set(finalSpec.id, terrain);
    }
    if (!accepted) throw new Error(`Could not generate a valid loop ${loop + 1} for seed "${seed}" in ${MAX_ATTEMPTS} attempts`);
    loops.push(accepted);
    yield { loop, attempt: accepted.attempts - 1, stage: "accepted" };
  }

  const par = loops.reduce((sum, l) => sum + l.par, 0);
  // Difficulty: hazards in play, length, and how hard the wind can blow. (The scripted
  // golfers are too accurate for their scores to separate courses; they prove playability.)
  const length = loops.reduce((sum, l) => sum + l.length, 0);
  let ponds = 0;
  let bunkers = 0;
  for (const l of loops) {
    ponds += l.spec.ponds.length;
    for (const h of l.spec.holes) bunkers += h.bunkers.length;
  }
  let difficulty = Math.round(ponds * 0.25 + bunkers * 0.04 + biome.wind[1] / 14 + (length / YARD - 3100) / 300 + (biome.wasteBeyond !== undefined ? 0.8 : 0) - 0.3);
  if (difficulty < 1) difficulty = 1;
  if (difficulty > 5) difficulty = 5;
  return {
    formatVersion: 1,
    id,
    seed,
    generatorVersion: GENERATOR_VERSION,
    name,
    biome: biomeId,
    loops,
    par,
    length,
    difficulty,
  };
}

/** Generates a complete, validated nine-hole course from a seed. */
export function generateCourse(seed: string, biomeId: BiomeId = biomeForSeed(seed)): GeneratedCourse {
  const steps = generateCourseSteps(seed, biomeId);
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
  }
}

/** Moves any pin that sits on a slope to the flattest spot comfortably inside its green. */
function repairPins(terrain: Terrain, spec: CourseSpec): { spec: CourseSpec; pins: Point2[] } | null {
  let changed = false;
  const pins: Point2[] = [];
  const holes = spec.holes.map((hole, i) => {
    const data = terrain.course.holes[i]!;
    const slopeAt = (p: Point2): number => {
      terrain.gradient(p.x, p.z);
      return Math.sqrt(terrain.gx * terrain.gx + terrain.gz * terrain.gz);
    };
    const safe = (p: Point2): boolean => {
      for (let a = 0; a < 8; a++) {
        const d = dir(a * 45 * DEGREE);
        if (terrain.surface(p.x + d.x * 4, p.z + d.z * 4) !== SURFACE.GREEN) return false;
      }
      return true;
    };
    if (slopeAt(data.pin) <= 0.028 && safe(data.pin)) {
      pins.push(data.pin);
      return hole;
    }
    let best: Point2 | null = null;
    let bestSlope = Infinity;
    for (let dx = -14; dx <= 14; dx += 2) {
      for (let dz = -14; dz <= 14; dz += 2) {
        const p = { x: data.greenCenter.x + dx, z: data.greenCenter.z + dz };
        if (terrain.surface(p.x, p.z) !== SURFACE.GREEN || !safe(p)) continue;
        const s = slopeAt(p);
        if (s < bestSlope) {
          bestSlope = s;
          best = p;
        }
      }
    }
    if (!best) {
      pins.push(data.pin);
      return hole;
    }
    changed = true;
    // Compute the pin exactly as the course builder will from the stored offset, so a
    // rebuilt course is bit-identical to this one.
    const pinDX = best.x - data.greenCenter.x;
    const pinDZ = best.z - data.greenCenter.z;
    pins.push({ x: data.greenCenter.x + pinDX, z: data.greenCenter.z + pinDZ });
    return { ...hole, green: { ...hole.green, pinDX, pinDZ } };
  });
  return changed ? { spec: { ...spec, holes }, pins } : null;
}

const loopCache = new Map<string, Terrain>();

/** The playable terrain for one loop of a generated course. Built on first use and kept. */
export function buildLoop(course: GeneratedCourse, loop: number): Terrain {
  const spec = course.loops[loop]!.spec;
  let terrain = loopCache.get(spec.id);
  if (!terrain) {
    terrain = new Terrain(buildCourse(spec));
    loopCache.set(spec.id, terrain);
  }
  return terrain;
}

/** Course length in yards, for display. */
export function courseYards(course: GeneratedCourse): number {
  return Math.round(course.length / YARD);
}
