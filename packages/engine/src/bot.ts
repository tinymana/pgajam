import { CLUBS, getClub, type Club } from "./clubs";
import { SURFACE, distance, segmentDistance, type HoleData, type Point2, type Terrain } from "./course";
import { atan2 } from "./dmath";
import { fullCarry, simulateShot, type ShotContext } from "./shot";
import { TUNING } from "./tuning";
import type { Environment, ShotInput } from "./types";
import { DEGREE } from "./units";

/**
 * A simple scripted golfer. It powers the club suggestion on the HUD and
 * automated play-throughs, and is the seed of the bots that will validate
 * generated courses in Phase 2. It plays straight shots only.
 */

/** Compass bearing from a to b in hundredths of a degree, 0–35999. */
export function bearingCdeg(a: Point2, b: Point2): number {
  const bearing = atan2(b.x - a.x, -(b.z - a.z)) / DEGREE;
  let cdeg = Math.round(bearing * 100);
  cdeg -= 36000 * Math.floor(cdeg / 36000);
  return cdeg;
}

/** The point on the hole's centreline `ahead` metres beyond the ball's nearest point, capped at the pin. */
export function targetAlong(hole: HoleData, ball: Point2, ahead: number): Point2 {
  const path = hole.centerline;
  let bestSeg = 0;
  let bestT = 0;
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const { d, t } = segmentDistance(ball, path[i - 1]!, path[i]!);
    if (d < best) {
      best = d;
      bestSeg = i - 1;
      bestT = t;
    }
  }
  let remaining = ahead;
  let seg = bestSeg;
  let t = bestT;
  for (;;) {
    const a = path[seg]!;
    const b = path[seg + 1]!;
    const len = distance(a, b);
    const left = len * (1 - t);
    if (remaining <= left) {
      const f = t + remaining / len;
      return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
    }
    remaining -= left;
    seg += 1;
    t = 0;
    if (seg >= path.length - 1) return hole.pin;
  }
}

/** The club a player would normally reach for from here. */
export function suggestClub(terrain: Terrain, hole: HoleData, ball: Point2): Club {
  const surface = terrain.surface(ball.x, ball.z);
  const toPin = distance(ball, hole.pin);
  if (surface === SURFACE.GREEN || (surface === SURFACE.FRINGE && toPin < 12)) return getClub("pt");
  const fullSwing = CLUBS.filter((c) => !c.putter);
  // Shortest club that reaches; the driver only from the tee.
  let pick = fullSwing[surface === SURFACE.TEE ? 0 : 1]!;
  for (const club of fullSwing) {
    if (club.id === "1w" && surface !== SURFACE.TEE) continue;
    if (fullCarry(club) >= toPin * 0.97) pick = club;
  }
  return pick;
}

/**
 * @param powerCap 1 for a scratch golfer who can swing flat out; lower (say 0.8) for a
 *   shorter hitter, used to check that a hole is playable without heroics.
 */
export function planShot(terrain: Terrain, hole: HoleData, ball: Point2, env: Environment, seed: number, powerCap = 1): ShotInput {
  const club = suggestClub(terrain, hole, ball);
  const toPin = distance(ball, hole.pin);
  const ctx: ShotContext = { ball, pin: hole.pin, env, carryBonus: 0, seed };
  const base = { clubId: club.id, pathCdeg: 0, faceCdeg: 0, strikeMil: 1000 } as const;

  if (club.putter) {
    // Search for the pace that finishes closest to (or in) the hole.
    const aimCdeg = bearingCdeg(ball, hole.pin);
    let best: ShotInput = { ...base, aimCdeg, powerMil: 300, shotType: "putt" };
    let bestMiss = Infinity;
    const g = TUNING.ground;
    const flat = Math.sqrt(2 * TUNING.surfaces[SURFACE.GREEN]!.rolling * TUNING.gravity * (toPin + 0.4)) / g.putterMaxSpeed;
    for (let k = -6; k <= 10; k++) {
      const powerMil = Math.max(20, Math.min(1000, Math.round(flat * 1000 * (1 + k * 0.05))));
      const input: ShotInput = { ...base, aimCdeg, powerMil, shotType: "putt" };
      const miss = simulateShot(terrain, ctx, input).stats.toPin;
      if (miss < bestMiss) {
        bestMiss = miss;
        best = input;
      }
    }
    return best;
  }

  const top = Math.round(1000 * powerCap);
  const reach = fullCarry(club) * powerCap;
  const target = toPin <= reach * 1.03 ? hole.pin : targetAlong(hole, ball, reach * 0.98);
  const want = distance(ball, target);
  let aimCdeg = bearingCdeg(ball, target);
  let lo = 150;
  let hi = top;
  let powerMil = top;
  // Two passes: find the power, then correct the aim for wind and slope, then refine the power.
  for (let pass = 0; pass < 2; pass++) {
    lo = 150;
    hi = top;
    for (let i = 0; i < 9; i++) {
      powerMil = Math.round((lo + hi) / 2);
      const result = simulateShot(terrain, ctx, { ...base, aimCdeg, powerMil, shotType: "full" });
      if (result.stats.total < want && result.outcome !== "ob") lo = powerMil;
      else hi = powerMil;
    }
    const result = simulateShot(terrain, ctx, { ...base, aimCdeg, powerMil, shotType: "full" });
    const landed = { x: result.final.x, z: result.final.z };
    let error = bearingCdeg(ball, landed) - bearingCdeg(ball, target);
    if (error > 18000) error -= 36000;
    if (error < -18000) error += 36000;
    aimCdeg -= error;
    aimCdeg -= 36000 * Math.floor(aimCdeg / 36000);
  }
  return { ...base, aimCdeg, powerMil, shotType: "full" };
}
