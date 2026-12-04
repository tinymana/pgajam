/**
 * Landmarks: the studio's buildings and creatures, set round each course to give it a sense of
 * place. A clubhouse and the starter's hut by the first tee, rain shelters by later tees, a
 * windmill, castle or lighthouse on the skyline, and a few surprises: an alligator on a pond bank,
 * Nessie out at sea, a pterodactyl wheeling over the desert, a UFO hanging in the distance.
 *
 * Presentation only. The engine never sees them: the ball flies through nothing because nothing
 * is ever put where a ball can go. Each stands well clear of every hole's line of play (see
 * CLEAR), or behind a tee, where shots never go. Where one is placed comes from the course itself
 * (its holes, ponds and id), so it is the same on every machine and every visit.
 */
import { SURFACE, type CourseData, type Point2, type Terrain } from "@pgajam/engine";

export type LandmarkKind = "clubhouse" | "shack" | "shelter" | "windmill" | "castle" | "lighthouse" | "gator" | "nessy" | "ptero" | "ufo";

export interface Landmark {
  kind: LandmarkKind;
  x: number;
  z: number;
  /** Height of its base; null stands it on the ground. */
  y: number | null;
  /** Turn about the vertical, radians: every model's front looks along +z, so 0 faces +z. */
  yaw: number;
  /** Its size in metres (height for buildings and Nessie, length or span for the rest). */
  size: number;
  /** Trees within this many metres of it are left out, so none grows through it. */
  clear: number;
  /** How it moves, if it does: a slow circle overhead, a hover, or a lazy swim. */
  motion?: "circle" | "hover" | "swim";
}

/** How far a building keeps from any hole's line of play, metres (tee to green, and 45 m past the green). */
export const CLEAR = 75;

/** Ground a building may stand on: rough or out of bounds (and in the desert, the open sand). */
const LAND = new Set<number>([SURFACE.ROUGH, SURFACE.OB]);
const DESERT_LAND = new Set<number>([SURFACE.ROUGH, SURFACE.OB, SURFACE.SAND]);

/** A repeatable random stream from the course's id. */
function stream(id: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function segmentDistance(p: Point2, a: Point2, b: Point2): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = dx * dx + dz * dz;
  const t = len > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

/** Each hole's line of play: tee, its route, the green, and on 45 m past it (a long shot runs through). */
export function playLines(course: CourseData): Point2[][] {
  return course.holes.map((hole) => {
    const line: Point2[] = [hole.tee, ...hole.centerline, hole.greenCenter];
    const a = line[line.length - 2]!;
    const b = line[line.length - 1]!;
    const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    line.push({ x: b.x + ((b.x - a.x) / d) * 45, z: b.z + ((b.z - a.z) / d) * 45 });
    return line;
  });
}

function lineDistance(p: Point2, line: readonly Point2[]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) best = Math.min(best, segmentDistance(p, line[i - 1]!, line[i]!));
  return best;
}

/** The way a hole sets off from its tee. */
function teeDirection(course: CourseData, i: number): Point2 {
  const hole = course.holes[i]!;
  const next = hole.centerline.find((p) => Math.hypot(p.x - hole.tee.x, p.z - hole.tee.z) > 20) ?? hole.greenCenter;
  const d = Math.hypot(next.x - hole.tee.x, next.z - hole.tee.z) || 1;
  return { x: (next.x - hole.tee.x) / d, z: (next.z - hole.tee.z) / d };
}

/** Turn that faces a model's front from (x, z) toward (tx, tz). */
function facing(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(tx - x, tz - z);
}

export function placeLandmarks(terrain: Terrain): Landmark[] {
  const course = terrain.course;
  if (course.holes.length === 0) return [];
  const random = stream(course.id);
  const loop = Number(/-loop(\d+)$/.exec(course.id)?.[1] ?? "0");
  const lines = playLines(course);
  const minX = course.originX;
  const minZ = course.originZ;
  const maxX = minX + (course.cols - 1) * course.cell;
  const maxZ = minZ + (course.rows - 1) * course.cell;
  const centre = { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 };
  const placed: Landmark[] = [];
  const land = course.biome === "desert" ? DESERT_LAND : LAND;

  /** Clear of every line of play (or, for `own`, only behind that hole's tee), of everything placed, and on plain ground. */
  const fits = (p: Point2, radius: number, own: number | null): boolean => {
    if (p.x - radius < minX + 8 || p.x + radius > maxX - 8 || p.z - radius < minZ + 8 || p.z + radius > maxZ - 8) return false;
    for (let i = 0; i < lines.length; i++) {
      if (i === own) {
        // Beside or behind its own tee: never ahead of it, and off the tee itself.
        const d = teeDirection(course, i);
        const tee = course.holes[i]!.tee;
        if ((p.x - tee.x) * d.x + (p.z - tee.z) * d.z > -2) return false;
        if (lineDistance(p, lines[i]!) < radius + 8) return false;
      } else if (lineDistance(p, lines[i]!) < CLEAR + radius) {
        return false;
      }
    }
    for (const other of placed) if (Math.hypot(other.x - p.x, other.z - p.z) < other.clear + radius + 4) return false;
    // Plain ground under it and round its edge, and not too steep to stand a building on.
    const h0 = terrain.height(p.x, p.z);
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * Math.PI * 2;
      const r = k === 8 ? 0 : radius;
      const x = p.x + Math.cos(a) * r;
      const z = p.z + Math.sin(a) * r;
      if (!land.has(terrain.surface(x, z))) return false;
      if (Math.abs(terrain.height(x, z) - h0) > Math.max(2.5, radius * 0.18)) return false;
    }
    return true;
  };

  /** Beside a hole's tee (a starter's hut, a rain shelter): a little behind and off to one side. */
  const byTee = (i: number, kind: LandmarkKind, size: number, radius: number, back: [number, number], side: [number, number]): void => {
    const hole = course.holes[i];
    if (!hole) return;
    const d = teeDirection(course, i);
    const flip = random() < 0.5 ? 1 : -1;
    for (const s of [flip, -flip]) {
      for (let b = back[0]; b <= back[1]; b += 3) {
        for (let l = side[0]; l <= side[1]; l += 3) {
          const p = { x: hole.tee.x - d.x * b + d.z * l * s, z: hole.tee.z - d.z * b - d.x * l * s };
          if (!fits(p, radius, i)) continue;
          // Facing the tee, so its front is what the golfer sees.
          placed.push({ kind, x: p.x, z: p.z, y: null, yaw: facing(p.x, p.z, hole.tee.x, hole.tee.z), size, clear: radius });
          return;
        }
      }
    }
  };

  /** How many tees look toward p, 180–700 m off, within 35° of the way the hole goes: a landmark there is on someone's skyline. */
  const seen = (p: Point2): number => {
    let n = 0;
    course.holes.forEach((hole, i) => {
      const d = teeDirection(course, i);
      const dx = p.x - hole.tee.x;
      const dz = p.z - hole.tee.z;
      const far = Math.hypot(dx, dz);
      if (far > 180 && far < 700 && (dx * d.x + dz * d.z) / far > Math.cos((35 * Math.PI) / 180)) n++;
    });
    return n;
  };

  /** On open ground inside the course, as far from play as it can be and in view from a tee if possible. */
  const inland = (kind: LandmarkKind, size: number, radius: number): void => {
    let best: Point2 | null = null;
    let bestScore = -Infinity;
    const jitter = random() * 20;
    for (let x = minX + 40 + jitter; x < maxX - 40; x += 20) {
      for (let z = minZ + 40 + jitter; z < maxZ - 40; z += 20) {
        const p = { x, z };
        if (!fits(p, radius, null)) continue;
        const room = Math.min(...lines.map((line) => lineDistance(p, line)));
        const score = seen(p) * 60 + Math.min(room, 200) * 0.3 + random() * 10;
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
    }
    if (!best) return;
    placed.push({ kind, x: best.x, z: best.z, y: null, yaw: facing(best.x, best.z, centre.x, centre.z), size, clear: radius });
  };

  /** Out past the course's edge (at sea, or in the far desert), where it is most in view. */
  const offshore = (kind: LandmarkKind, out: number, size: number, y: number, motion?: Landmark["motion"]): void => {
    let best: Point2 | null = null;
    let bestScore = -Infinity;
    const steps = 48;
    for (let k = 0; k < steps; k++) {
      const t = (k + random()) / steps;
      // Round the square's edge, then out from it.
      const side = Math.floor(t * 4);
      const u = (t * 4) % 1;
      const edge =
        side === 0 ? { x: minX + u * (maxX - minX), z: minZ, nx: 0, nz: -1 }
        : side === 1 ? { x: maxX, z: minZ + u * (maxZ - minZ), nx: 1, nz: 0 }
        : side === 2 ? { x: maxX - u * (maxX - minX), z: maxZ, nx: 0, nz: 1 }
        : { x: minX, z: maxZ - u * (maxZ - minZ), nx: -1, nz: 0 };
      const p = { x: edge.x + edge.nx * out, z: edge.z + edge.nz * out };
      if (placed.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 120)) continue;
      const score = seen(p) + random() * 0.5;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (!best) return;
    placed.push({ kind, x: best.x, z: best.z, y, yaw: facing(best.x, best.z, centre.x, centre.z), size, clear: 0, ...(motion ? { motion } : {}) });
  };

  const biome = course.biome;
  // Round the first tee of the round: the clubhouse behind it, the starter's hut beside it.
  if (loop === 0) {
    byTee(0, "clubhouse", 14.5, 24, [40, 110], [0, 60]);
    byTee(0, "shack", 6.6, 6, [2, 16], [14, 28]);
  } else {
    byTee(0, "shelter", 7, 6, [2, 16], [14, 28]);
  }
  if (course.holes.length > 2 && random() < 0.6) byTee(2, "shelter", 7, 6, [2, 16], [14, 28]);

  // A landmark on the skyline, a different one on each loop.
  const skyline: Record<string, (LandmarkKind | null)[]> = {
    parkland: ["windmill", "castle", "windmill"],
    links: ["lighthouse", "castle", "lighthouse"],
    desert: ["ufo", "ptero", "ufo"],
  };
  const mark = (skyline[biome] ?? skyline["parkland"]!)[loop % 3];
  if (mark === "windmill") inland("windmill", 34, 18);
  else if (mark === "castle") inland("castle", 46, 28);
  // The lighthouse stands on its own rock out at sea (the sea is 9 m down, past the course's edge).
  else if (mark === "lighthouse") offshore("lighthouse", 110, 60, -9.5);
  else if (mark === "ufo") offshore("ufo", 260, 20, 70, "hover");
  else if (mark === "ptero") placed.push({ kind: "ptero", x: centre.x, z: centre.z, y: 85, yaw: 0, size: 10, clear: 0, motion: "circle" });

  // Out at sea off a links, Nessie, now and then.
  if (biome === "links" && (loop === 1 || random() < 0.35)) offshore("nessy", 160, 9, -10, "swim");

  // An alligator sunning itself on a pond bank (not in the cold of the links), at the bank's quietest spot.
  if (biome !== "links") {
    for (const pond of course.ponds.slice(0, 2)) {
      if (random() < 0.4) continue;
      let best: { p: Point2; room: number; a: number } | null = null;
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        const p = { x: pond.x + Math.cos(a) * pond.rx * 1.08, z: pond.z + Math.sin(a) * pond.rz * 1.08 };
        if (terrain.surface(p.x, p.z) === SURFACE.WATER) continue;
        const room = Math.min(...lines.map((line) => lineDistance(p, line)));
        if (!best || room > best.room) best = { p, room, a };
      }
      if (best && best.room > 14) placed.push({ kind: "gator", x: best.p.x, z: best.p.z, y: null, yaw: facing(best.p.x, best.p.z, pond.x, pond.z) + (random() - 0.5) * 0.8, size: 3.4, clear: 2 });
    }
  }
  return placed;
}
