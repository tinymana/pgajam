/**
 * Course data and terrain sampling.
 *
 * A course is plain data: a height grid, a surface-type grid, and hole
 * definitions. The renderer draws these grids and the physics samples the
 * same grids, so what the player sees is what the ball feels. The procedural
 * generator (Phase 2) will emit exactly this structure.
 */
export const SURFACE = {
  TEE: 0,
  FAIRWAY: 1,
  FRINGE: 2,
  GREEN: 3,
  ROUGH: 4,
  SAND: 5,
  WATER: 6,
  OB: 7,
} as const;

export type SurfaceId = (typeof SURFACE)[keyof typeof SURFACE];

export const SURFACE_NAMES: readonly string[] = ["Tee", "Fairway", "Fringe", "Green", "Rough", "Sand", "Water", "Out of bounds"];

export interface Point2 {
  readonly x: number;
  readonly z: number;
}

export interface HoleData {
  readonly index: number;
  readonly par: number;
  /** Length along the centreline, metres. */
  readonly length: number;
  readonly tee: Point2;
  readonly pin: Point2;
  readonly greenCenter: Point2;
  /** Intended route from tee to green. */
  readonly centerline: readonly Point2[];
}

export interface Pond {
  readonly x: number;
  readonly z: number;
  readonly rx: number;
  readonly rz: number;
  /** Water surface height. */
  readonly level: number;
  /**
   * What makes the bank irregular rather than an ellipse: the strength of a two-lobed and a
   * three-lobed wave around the pond, each as a pair of coefficients. See pondReach.
   */
  readonly shape: readonly [number, number, number, number];
}

/**
 * How far the pond reaches in the direction (ux, uz) from its centre, as a share of its
 * rx/rz ellipse: between 0.6 and 1, so a pond never spills outside the ellipse it was placed with.
 * (ux, uz) must be a unit vector, measured in the ellipse's own proportions. Arithmetic only, so
 * the bank is the same on every machine.
 */
export function pondReach(pond: Pond, ux: number, uz: number): number {
  const [p2, q2, p3, q3] = pond.shape;
  const c2 = ux * ux - uz * uz;
  const s2 = 2 * ux * uz;
  const c3 = ux * (4 * ux * ux - 3);
  const s3 = uz * (3 - 4 * uz * uz);
  return 0.8 + p2 * c2 + q2 * s2 + p3 * c3 + q3 * s3;
}

/** Where (x, z) is against the pond's bank: 0 at the centre, 1 on the bank, more outside. */
export function pondNorm(x: number, z: number, pond: Pond): number {
  const dx = (x - pond.x) / pond.rx;
  const dz = (z - pond.z) / pond.rz;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 1e-9) return 0;
  return d / pondReach(pond, dx / d, dz / d);
}

export interface Tree {
  readonly x: number;
  readonly z: number;
  readonly height: number;
  readonly radius: number;
}

export interface CourseData {
  readonly formatVersion: 1;
  readonly id: string;
  readonly name: string;
  /** Which environment this course belongs to; drives scenery, wind and air density. */
  readonly biome: string;
  readonly originX: number;
  readonly originZ: number;
  /** Height grid: cell size in metres, dimensions, row-major heights. */
  readonly cell: number;
  readonly cols: number;
  readonly rows: number;
  readonly heights: Float32Array;
  /** Surface grid, finer than the height grid. */
  readonly surfaceCell: number;
  readonly surfaceCols: number;
  readonly surfaceRows: number;
  readonly surfaces: Uint8Array;
  readonly holes: readonly HoleData[];
  readonly ponds: readonly Pond[];
  /** Scenery only for now: trees do not yet block the ball. */
  readonly trees: readonly Tree[];
  /** The spec it was built from, for drawing its surfaces' exact edges (see edgeDistances). */
  readonly spec?: import("./courseBuilder").CourseSpec;
}

/** Samples a course. Heights use bicubic (Catmull–Rom) interpolation so slopes are smooth for putting. */
export class Terrain {
  /** Gradient outputs, written by gradient(). */
  gx = 0;
  gz = 0;

  private readonly maxX: number;
  private readonly maxZ: number;

  constructor(readonly course: CourseData) {
    this.maxX = course.originX + (course.cols - 1) * course.cell;
    this.maxZ = course.originZ + (course.rows - 1) * course.cell;
  }

  /** Terrain height in metres. Arrow property so it can be passed directly as a HeightFn. */
  readonly height = (x: number, z: number): number => {
    const c = this.course;
    let u = (x - c.originX) / c.cell;
    let v = (z - c.originZ) / c.cell;
    const uMax = c.cols - 2.000001;
    const vMax = c.rows - 2.000001;
    if (u < 1) u = 1;
    else if (u > uMax) u = uMax;
    if (v < 1) v = 1;
    else if (v > vMax) v = vMax;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const s = u - i;
    const t = v - j;

    const a0 = (((-s + 2) * s - 1) * s) / 2;
    const a1 = ((3 * s - 5) * s * s + 2) / 2;
    const a2 = (((-3 * s + 4) * s + 1) * s) / 2;
    const a3 = ((s - 1) * s * s) / 2;
    const b0 = (((-t + 2) * t - 1) * t) / 2;
    const b1 = ((3 * t - 5) * t * t + 2) / 2;
    const b2 = (((-3 * t + 4) * t + 1) * t) / 2;
    const b3 = ((t - 1) * t * t) / 2;

    const h = c.heights;
    const cols = c.cols;
    let row = (j - 1) * cols + i - 1;
    const r0 = a0 * h[row]! + a1 * h[row + 1]! + a2 * h[row + 2]! + a3 * h[row + 3]!;
    row += cols;
    const r1 = a0 * h[row]! + a1 * h[row + 1]! + a2 * h[row + 2]! + a3 * h[row + 3]!;
    row += cols;
    const r2 = a0 * h[row]! + a1 * h[row + 1]! + a2 * h[row + 2]! + a3 * h[row + 3]!;
    row += cols;
    const r3 = a0 * h[row]! + a1 * h[row + 1]! + a2 * h[row + 2]! + a3 * h[row + 3]!;
    return b0 * r0 + b1 * r1 + b2 * r2 + b3 * r3;
  };

  /** Slope of the terrain (dh/dx, dh/dz), written to this.gx / this.gz. */
  gradient(x: number, z: number): void {
    const e = 0.25;
    this.gx = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e);
    this.gz = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e);
  }

  inBounds(x: number, z: number): boolean {
    return x >= this.course.originX && x <= this.maxX && z >= this.course.originZ && z <= this.maxZ;
  }

  surface(x: number, z: number): SurfaceId {
    const c = this.course;
    if (!this.inBounds(x, z)) return SURFACE.OB;
    let i = Math.floor((x - c.originX) / c.surfaceCell);
    let j = Math.floor((z - c.originZ) / c.surfaceCell);
    if (i >= c.surfaceCols) i = c.surfaceCols - 1;
    if (j >= c.surfaceRows) j = c.surfaceRows - 1;
    return c.surfaces[j * c.surfaceCols + i] as SurfaceId;
  }
}

export function distance(a: Point2, b: Point2): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  return Math.sqrt(dx * dx + dz * dz);
}

/** Distance from p to the segment a–b, and how far along the segment the nearest point is (0–1). */
export function segmentDistance(p: Point2, a: Point2, b: Point2): { d: number; t: number } {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const len2 = abx * abx + abz * abz;
  let t = len2 > 0 ? ((p.x - a.x) * abx + (p.z - a.z) * abz) / len2 : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const dx = p.x - (a.x + abx * t);
  const dz = p.z - (a.z + abz * t);
  return { d: Math.sqrt(dx * dx + dz * dz), t };
}
