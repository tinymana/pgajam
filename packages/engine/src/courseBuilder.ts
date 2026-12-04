import { SURFACE, Terrain, distance, pondNorm, segmentDistance, type CourseData, type HoleData, type Point2, type Pond, type Tree } from "./course";
import { PI, cos as dcos } from "./dmath";
import { Rng } from "./rng";

/**
 * Turns a compact description of holes into full course data: shaped terrain
 * plus a surface map. Hand-authored courses use it now; the procedural
 * generator will produce these specs from a seed in Phase 2.
 */
export interface GreenSpec {
  readonly rx: number;
  readonly rz: number;
  /** Overall tilt as rise per metre along x and z. */
  readonly slopeX: number;
  readonly slopeZ: number;
  /** Optional tier: height step across the green along the given direction. */
  readonly tierHeight?: number;
  readonly tierDirX?: number;
  readonly tierDirZ?: number;
  /** Pin position relative to the green centre. */
  readonly pinDX: number;
  readonly pinDZ: number;
}

export interface HoleSpec {
  readonly par: number;
  /** Tee, any turning points, then the green centre. */
  readonly path: readonly Point2[];
  readonly fairwayWidth: number;
  /** Fairway begins this far from the tee (0 = from the tee; par 3s typically have none). */
  readonly fairwayStart: number;
  readonly green: GreenSpec;
  readonly bunkers: readonly { x: number; z: number; r: number }[];
}

export interface CourseSpec {
  readonly id: string;
  readonly name: string;
  readonly seed: string;
  readonly originX: number;
  readonly originZ: number;
  readonly width: number;
  readonly depth: number;
  /** Height of the broad landforms and of the fine bumps, metres. */
  readonly reliefBroad: number;
  readonly reliefFine: number;
  readonly holes: readonly HoleSpec[];
  readonly ponds: readonly { x: number; z: number; rx: number; rz: number }[];
  readonly treeCount: number;
  /** Environment id (see generator BIOMES). Defaults to parkland. */
  readonly biome?: string;
  /**
   * Desert-style waste: ground further than this many metres from any fairway,
   * green or tee is sand instead of rough. Omit for ordinary rough everywhere.
   */
  readonly wasteBeyond?: number;
  /** Testing aid: make every in-bounds cell this surface. */
  readonly uniformSurface?: number;
  /**
   * Shaped land added to the broad relief: hills and mounds (the driving ranges' big hills, D-68).
   * Each is a smooth bell, `height` metres at its middle, falling to nothing at `rx` across and at
   * `rzPlus` / `rzMinus` along z on either side, so a hill can rise steeply and fall away long.
   * Courses without them are unchanged.
   */
  readonly landforms?: readonly Landform[];
}

export interface Landform {
  readonly x: number;
  readonly z: number;
  readonly rx: number;
  /** Reach on the side of larger z, and of smaller z. */
  readonly rzPlus: number;
  readonly rzMinus: number;
  /** Metres at the middle; negative for a hollow. */
  readonly height: number;
  /**
   * "ramp": a ridge across the land (rx is its half-length, flat along most of it). It rises as a
   * smooth bell from rzPlus away on the larger-z side, then runs down a long, even slope over
   * rzMinus on the other side to `drop` metres below the land, and stays down there. A ball that
   * lands on the slope keeps running. Otherwise a bell.
   */
  readonly shape?: "bell" | "ramp";
  readonly drop?: number;
}

/** The ramp's fall over its slope, 0 at the crest to 1 at the foot: even, with rounded ends (15% each). */
function rampFall(t: number): number {
  const a = 0.15;
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  if (t < a) return (t * t) / (2 * a * (1 - a));
  if (t > 1 - a) return 1 - ((1 - t) * (1 - t)) / (2 * a * (1 - a));
  return (t - a / 2) / (1 - a);
}

/** A landform's height at (x, z): a cosine bell smooth to its edge, or a ramp (see Landform). */
export function landformHeight(form: Landform, x: number, z: number): number {
  if (form.shape === "ramp") {
    const across = 1 - smoothstep(0.75, 1, Math.abs(x - form.x) / form.rx);
    if (across <= 0) return 0;
    const s = z - form.z;
    if (s >= 0) return s >= form.rzPlus ? 0 : across * form.height * (0.5 + 0.5 * dcos((PI * s) / form.rzPlus));
    const drop = form.drop ?? 0;
    return across * (form.height - (form.height + drop) * rampFall(-s / form.rzMinus));
  }
  const dx = (x - form.x) / form.rx;
  const dz = (z - form.z) / (z >= form.z ? form.rzPlus : form.rzMinus);
  const r = Math.sqrt(dx * dx + dz * dz);
  return r >= 1 ? 0 : form.height * (0.5 + 0.5 * dcos(PI * r));
}

const HEIGHT_CELL = 2;
/** How far a bunker's grass lip reaches out past its sand, in metres. */
const BUNKER_LIP_WIDTH = 2.6;
const SURFACE_CELL = 1;
const OB_MARGIN = 6;

function smoothstep(e0: number, e1: number, x: number): number {
  let t = (x - e0) / (e1 - e0);
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return t * t * (3 - 2 * t);
}

/** Smooth value noise over the unit square on a seeded lattice. */
function makeNoise(rng: Rng, cellsX: number, cellsZ: number): (u: number, v: number) => number {
  const w = cellsX + 2;
  const lattice = new Float64Array(w * (cellsZ + 2));
  for (let i = 0; i < lattice.length; i++) lattice[i] = rng.next();
  return (u, v) => {
    const fx = u * cellsX;
    const fz = v * cellsZ;
    let x0 = Math.floor(fx);
    let z0 = Math.floor(fz);
    if (x0 < 0) x0 = 0;
    else if (x0 > cellsX) x0 = cellsX;
    if (z0 < 0) z0 = 0;
    else if (z0 > cellsZ) z0 = cellsZ;
    const tx = fx - x0;
    const tz = fz - z0;
    const sx = tx * tx * (3 - 2 * tx);
    const sz = tz * tz * (3 - 2 * tz);
    const i = z0 * w + x0;
    const top = lattice[i]! + (lattice[i + 1]! - lattice[i]!) * sx;
    const bottom = lattice[i + w]! + (lattice[i + w + 1]! - lattice[i + w]!) * sx;
    return top + (bottom - top) * sz;
  };
}

function pathLength(path: readonly Point2[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += distance(path[i - 1]!, path[i]!);
  return total;
}

/** Distance from p to a polyline, and distance travelled along it to the nearest point. */
function polylineDistance(p: Point2, path: readonly Point2[]): { d: number; along: number } {
  let best = Infinity;
  let bestAlong = 0;
  let travelled = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const len = distance(a, b);
    const { d, t } = segmentDistance(p, a, b);
    if (d < best) {
      best = d;
      bestAlong = travelled + t * len;
    }
    travelled += len;
  }
  return { d: best, along: bestAlong };
}

function ellipseNorm(x: number, z: number, cx: number, cz: number, rx: number, rz: number): number {
  const dx = (x - cx) / rx;
  const dz = (z - cz) / rz;
  return Math.sqrt(dx * dx + dz * dz);
}

export function buildCourse(spec: CourseSpec): CourseData {
  const root = Rng.fromString(spec.seed);
  const cols = Math.floor(spec.width / HEIGHT_CELL) + 1;
  const rows = Math.floor(spec.depth / HEIGHT_CELL) + 1;
  const broad = makeNoise(root.stream("broad"), 6, 6);
  const mid = makeNoise(root.stream("mid"), 16, 16);
  const fine = makeNoise(root.stream("fine"), 60, 60);

  const landforms = spec.landforms ?? [];
  const smoothBase = (x: number, z: number): number => {
    const u = (x - spec.originX) / spec.width;
    const v = (z - spec.originZ) / spec.depth;
    let h = (broad(u, v) - 0.5) * spec.reliefBroad + (mid(u, v) - 0.5) * spec.reliefBroad * 0.3;
    for (const form of landforms) h += landformHeight(form, x, z);
    return h;
  };
  const bumps = (x: number, z: number): number => {
    const u = (x - spec.originX) / spec.width;
    const v = (z - spec.originZ) / spec.depth;
    return (fine(u, v) - 0.5) * spec.reliefFine;
  };

  const holesMeta = spec.holes.map((hole) => {
    const tee = hole.path[0]!;
    const greenCenter = hole.path[hole.path.length - 1]!;
    const length = pathLength(hole.path);
    // Everything a hole does to the land happens within 60 m of its route, so points
    // outside this box can skip the hole entirely. Purely a speed-up: results are identical.
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of hole.path) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const reach = 60;
    const near = (x: number, z: number): boolean => x > minX - reach && x < maxX + reach && z > minZ - reach && z < maxZ + reach;
    return { hole, tee, greenCenter, length, near, greenBase: smoothBase(greenCenter.x, greenCenter.z), teeBase: smoothBase(tee.x, tee.z) };
  });
  const ponds: Pond[] = spec.ponds.map((p, i) => {
    // Each pond's bank wanders in and out of its ellipse: a two-lobed wave of up to 0.12 and a
    // three-lobed wave of up to 0.08, so together they stay within the 0.2 that pondReach allows.
    const rng = root.stream(`pond-${i}`);
    const wave = (most: number): [number, number] => {
      const a = rng.range(-1, 1);
      const b = rng.range(-1, 1);
      const size = Math.sqrt(a * a + b * b) || 1;
      const strength = most * rng.range(0.55, 1);
      return [(a / size) * strength, (b / size) * strength];
    };
    const [p2, q2] = wave(0.12);
    const [p3, q3] = wave(0.08);
    return { ...p, level: smoothBase(p.x, p.z) - 0.5, shape: [p2, q2, p3, q3] };
  });

  /** How strongly a point belongs to some fairway, 0–1. */
  const fairwayWeight = (p: Point2): number => {
    let w = 0;
    for (const m of holesMeta) {
      if (!m.near(p.x, p.z)) continue;
      const { d, along } = polylineDistance(p, m.hole.path);
      if (along < m.hole.fairwayStart) continue;
      const half = m.hole.fairwayWidth / 2;
      const here = 1 - smoothstep(half, half + 10, d);
      if (here > w) w = here;
    }
    return w;
  };

  const heightAt = (x: number, z: number): number => {
    const p = { x, z };
    let h = smoothBase(x, z) + bumps(x, z) * (1 - 0.85 * fairwayWeight(p));

    for (const m of holesMeta) {
      if (!m.near(x, z)) continue;
      const g = m.hole.green;
      const c = m.greenCenter;
      const norm = ellipseNorm(x, z, c.x, c.z, g.rx, g.rz);
      if (norm < 2.2) {
        let target = m.greenBase + g.slopeX * (x - c.x) + g.slopeZ * (z - c.z);
        if (g.tierHeight) {
          const across = (x - c.x) * (g.tierDirX ?? 0) + (z - c.z) * (g.tierDirZ ?? 1);
          target += g.tierHeight * (smoothstep(-4, 4, across) - 0.5);
        }
        h = target + (h - target) * smoothstep(1.05, 2.2, norm);
      }
      const dTee = distance(p, m.tee);
      if (dTee < 12) h = m.teeBase + 0.25 + (h - m.teeBase - 0.25) * smoothstep(5, 12, dTee);
      // Bunkers are cut into the ground, as real ones are: a steep sand face drops from the edge
      // to a near-flat floor, and a grass lip stands up just outside, highest on the side facing
      // the green (the face you play out over). Sized for the 2 m height grid: the face and lip
      // are each a couple of metres wide so the grid can draw them. No lip rises on a green itself.
      for (const b of m.hole.bunkers) {
        const d = distance(p, b);
        if (d > b.r + BUNKER_LIP_WIDTH) continue;
        const inside = b.r - d;
        const depth = Math.min(1, Math.max(0.6, 0.35 + 0.07 * b.r));
        const face = Math.min(3.2, Math.max(1.8, b.r * 0.45));
        const q = d / b.r;
        const dip = inside > -0.3 ? depth * smoothstep(-0.3, face, inside) + 0.08 * Math.max(0, 1 - q * q) : 0;
        const gx = c.x - b.x;
        const gz = c.z - b.z;
        const toGreen = Math.sqrt(gx * gx + gz * gz) || 1;
        const facing = d > 0 ? ((x - b.x) * gx + (z - b.z) * gz) / (d * toGreen) : 0;
        const lipHeight = (0.12 + 0.28 * Math.max(0, facing)) * smoothstep(1, 1.35, norm);
        const lip = lipHeight * (inside < 0 ? smoothstep(-BUNKER_LIP_WIDTH, 0, inside) : 1 - smoothstep(0, face * 0.7, inside));
        h += lip - dip;
      }
    }
    for (const pond of ponds) {
      if (Math.abs(x - pond.x) > pond.rx * 1.7 || Math.abs(z - pond.z) > pond.rz * 1.7) continue;
      const norm = pondNorm(x, z, pond);
      if (norm < 1.6) {
        // The bed meets the water's surface right at the bank, so where the water ends is where the hazard ends.
        const bed = pond.level + 0.06 - 1.3 * (1 - (norm < 1 ? norm * norm : 1));
        h = bed + (h - bed) * smoothstep(1, 1.6, norm);
        // On the downhill side the land would otherwise sit below the water. A low bank holds it in.
        const rim = pond.level + 0.06;
        if (norm >= 1 && h < rim) h += (rim - h) * (1 - smoothstep(1.25, 1.6, norm));
      }
    }
    return h;
  };

  const heights = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      heights[j * cols + i] = heightAt(spec.originX + i * HEIGHT_CELL, spec.originZ + j * HEIGHT_CELL);
    }
  }

  const surfaceCols = Math.floor(spec.width / SURFACE_CELL);
  const surfaceRows = Math.floor(spec.depth / SURFACE_CELL);
  const surfaces = new Uint8Array(surfaceCols * surfaceRows);
  const classify = (x: number, z: number): number => {
    if (
      x < spec.originX + OB_MARGIN ||
      z < spec.originZ + OB_MARGIN ||
      x > spec.originX + spec.width - OB_MARGIN ||
      z > spec.originZ + spec.depth - OB_MARGIN
    )
      return SURFACE.OB;
    if (spec.uniformSurface !== undefined) return spec.uniformSurface;
    const p = { x, z };
    for (const pond of ponds) {
      // A pond never reaches outside its ellipse's box, so most points skip the exact test.
      if (Math.abs(x - pond.x) > pond.rx || Math.abs(z - pond.z) > pond.rz) continue;
      if (pondNorm(x, z, pond) < 1) return SURFACE.WATER;
    }
    for (const m of holesMeta) if (m.near(x, z)) for (const b of m.hole.bunkers) if (distance(p, b) < b.r) return SURFACE.SAND;
    let fringe = false;
    for (const m of holesMeta) {
      if (!m.near(x, z)) continue;
      const g = m.hole.green;
      const norm = ellipseNorm(x, z, m.greenCenter.x, m.greenCenter.z, g.rx, g.rz);
      if (norm < 1) return SURFACE.GREEN;
      if (ellipseNorm(x, z, m.greenCenter.x, m.greenCenter.z, g.rx + 3, g.rz + 3) < 1) fringe = true;
    }
    if (fringe) return SURFACE.FRINGE;
    for (const m of holesMeta) {
      if (!m.near(x, z)) continue;
      const dir = m.hole.path[1]!;
      const len = distance(m.tee, dir);
      const fx = (dir.x - m.tee.x) / len;
      const fz = (dir.z - m.tee.z) / len;
      const along = (x - m.tee.x) * fx + (z - m.tee.z) * fz;
      const across = (x - m.tee.x) * -fz + (z - m.tee.z) * fx;
      if (along > -4 && along < 4 && across > -5 && across < 5) return SURFACE.TEE;
    }
    let nearest = Infinity;
    for (const m of holesMeta) {
      if (!m.near(x, z)) continue;
      const { d, along } = polylineDistance(p, m.hole.path);
      if (along >= m.hole.fairwayStart && d < m.hole.fairwayWidth / 2) return SURFACE.FAIRWAY;
      const edge = along >= m.hole.fairwayStart ? d - m.hole.fairwayWidth / 2 : d;
      if (edge < nearest) nearest = edge;
    }
    // Desert waste: beyond a band of rough beside each hole, the ground is sand.
    if (spec.wasteBeyond !== undefined && nearest > spec.wasteBeyond) return SURFACE.SAND;
    return SURFACE.ROUGH;
  };
  for (let j = 0; j < surfaceRows; j++) {
    for (let i = 0; i < surfaceCols; i++) {
      surfaces[j * surfaceCols + i] = classify(spec.originX + (i + 0.5) * SURFACE_CELL, spec.originZ + (j + 0.5) * SURFACE_CELL);
    }
  }

  const holes: HoleData[] = holesMeta.map((m, index) => ({
    index,
    par: m.hole.par,
    length: m.length,
    tee: m.tee,
    pin: { x: m.greenCenter.x + m.hole.green.pinDX, z: m.greenCenter.z + m.hole.green.pinDZ },
    greenCenter: m.greenCenter,
    centerline: m.hole.path,
  }));

  // Trees: scenery in the rough, kept clear of every playing corridor.
  const trees: Tree[] = [];
  const treeRng = root.stream("trees");
  let attempts = spec.treeCount * 8;
  while (trees.length < spec.treeCount && attempts-- > 0) {
    const x = spec.originX + OB_MARGIN + treeRng.next() * (spec.width - 2 * OB_MARGIN);
    const z = spec.originZ + OB_MARGIN + treeRng.next() * (spec.depth - 2 * OB_MARGIN);
    const height = treeRng.range(7, 15);
    const radius = treeRng.range(2.2, 4.2);
    const ground = classify(x, z);
    // Scenery stands in the rough, or out in the waste on desert courses.
    if (ground !== SURFACE.ROUGH && !(spec.wasteBeyond !== undefined && ground === SURFACE.SAND)) continue;
    let clear = true;
    for (const m of holesMeta) {
      const { d } = polylineDistance({ x, z }, m.hole.path);
      if (d < m.hole.fairwayWidth / 2 + 13 || distance({ x, z }, m.greenCenter) < 30 || distance({ x, z }, m.tee) < 16) clear = false;
      for (const b of m.hole.bunkers) if (distance({ x, z }, b) < b.r + 4) clear = false;
    }
    for (const pond of ponds) if (ellipseNorm(x, z, pond.x, pond.z, pond.rx + 6, pond.rz + 6) < 1) clear = false;
    if (clear) trees.push({ x, z, height, radius });
  }

  return {
    formatVersion: 1,
    id: spec.id,
    name: spec.name,
    biome: spec.biome ?? "parkland",
    originX: spec.originX,
    originZ: spec.originZ,
    cell: HEIGHT_CELL,
    cols,
    rows,
    heights,
    surfaceCell: SURFACE_CELL,
    surfaceCols,
    surfaceRows,
    surfaces,
    holes,
    ponds,
    trees,
    spec,
  };
}

/** Signed distances in metres to the edges of a course's surfaces: positive inside, negative outside. */
export interface EdgeDistances {
  sand: number;
  green: number;
  fringe: number;
  tee: number;
  fairway: number;
  /** Desert waste (sand beyond a band of rough); far negative on courses without it. */
  waste: number;
}

/**
 * The exact shapes behind the surface grid, for drawing. Play reads surfaces from the 1 m cells
 * (classify, in buildCourse); this measures the same shapes continuously (bunker circles, green
 * and fringe ellipses, tee boxes, fairway bands, the waste line), so a renderer can draw their
 * edges as smooth lines. Distances are exact for circles, boxes and bands, and first-order
 * (accurate near the edge, which is all that is drawn from them) for ellipses.
 */
export function edgeDistances(spec: CourseSpec): (x: number, z: number, out: EdgeDistances) => void {
  const holes = spec.holes.map((hole) => {
    const tee = hole.path[0]!;
    const green = hole.path[hole.path.length - 1]!;
    const dir = hole.path[1]!;
    const len = distance(tee, dir) || 1;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of hole.path) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    return { hole, tee, green, fx: (dir.x - tee.x) / len, fz: (dir.z - tee.z) / len, minX: minX - 60, maxX: maxX + 60, minZ: minZ - 60, maxZ: maxZ + 60 };
  });
  const ellipse = (x: number, z: number, cx: number, cz: number, rx: number, rz: number): number => {
    const dx = x - cx;
    const dz = z - cz;
    const norm = Math.sqrt((dx / rx) * (dx / rx) + (dz / rz) * (dz / rz));
    const gx = dx / (rx * rx);
    const gz = dz / (rz * rz);
    const grad = Math.sqrt(gx * gx + gz * gz);
    return grad > 1e-9 ? ((1 - norm) * norm) / grad : Math.min(rx, rz);
  };
  const FAR = -1e3;
  return (x, z, out) => {
    out.sand = out.green = out.fringe = out.tee = out.fairway = FAR;
    let nearest = Infinity;
    const p = { x, z };
    for (const m of holes) {
      if (x < m.minX || x > m.maxX || z < m.minZ || z > m.maxZ) continue;
      for (const b of m.hole.bunkers) out.sand = Math.max(out.sand, b.r - distance(p, b));
      const g = m.hole.green;
      out.green = Math.max(out.green, ellipse(x, z, m.green.x, m.green.z, g.rx, g.rz));
      out.fringe = Math.max(out.fringe, ellipse(x, z, m.green.x, m.green.z, g.rx + 3, g.rz + 3));
      const along = (x - m.tee.x) * m.fx + (z - m.tee.z) * m.fz;
      const across = (x - m.tee.x) * -m.fz + (z - m.tee.z) * m.fx;
      const ax = Math.abs(along) - 4;
      const cz = Math.abs(across) - 5;
      const ox = Math.max(ax, 0);
      const oz = Math.max(cz, 0);
      out.tee = Math.max(out.tee, ax < 0 && cz < 0 ? Math.min(-ax, -cz) : -Math.sqrt(ox * ox + oz * oz));
      const { d, along: travelled } = polylineDistance(p, m.hole.path);
      const half = m.hole.fairwayWidth / 2;
      out.fairway = Math.max(out.fairway, Math.min(half - d, travelled - m.hole.fairwayStart));
      const edge = travelled >= m.hole.fairwayStart ? d - half : d;
      if (edge < nearest) nearest = edge;
    }
    out.waste = spec.wasteBeyond !== undefined ? nearest - spec.wasteBeyond : FAR;
  };
}

/** A featureless course of one surface, for physics tests. */
export function buildFlatCourse(surface: number, size = 500): Terrain {
  return new Terrain(
    buildCourse({
      id: "flat",
      name: "Flat",
      seed: "flat",
      originX: -size / 2,
      originZ: -size,
      width: size,
      depth: size * 1.2,
      reliefBroad: 0,
      reliefFine: 0,
      holes: [],
      ponds: [],
      treeCount: 0,
      uniformSurface: surface,
    }),
  );
}
