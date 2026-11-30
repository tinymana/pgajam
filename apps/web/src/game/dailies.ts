/**
 * The daily challenges' rules and scoring (the server keeps the tries and the boards: 0008).
 *
 *   Target Practice  three bullseyes down the range at 75, 125 and 175 yards; three balls at each,
 *                    nine in all. Where each ball stops scores by ring: 50 / 25 / 10.
 *   Bullseye Drive   one drive at a giant bullseye painted 290 yards out. The score is the yards
 *                    the ball went, plus 50 / 25 / 10 for the ring it stops in. A ball that ends
 *                    up neither on the fairway nor in a ring scores nothing.
 *
 * Both are played on the third hole of Mana Springs (the long par 5), in a wind that is the same
 * for everyone all week.
 */
import { Rng } from "@pgajam/engine";

export type DailyKind = "targets" | "drive";

/** The hole both are played on (Mana Springs, by index). */
export const DAILY_HOLE = 2;

export const TARGET_YARDS = [75, 125, 175] as const;
export const SHOTS_PER_TARGET = 3;
export const TARGET_SHOTS = TARGET_YARDS.length * SHOTS_PER_TARGET;
/** Rings from the centre out: how far from the middle (yards) and what a ball stopping inside scores. */
export const TARGET_RINGS = [
  { yards: 2.5, points: 50 },
  { yards: 6, points: 25 },
  { yards: 12, points: 10 },
] as const;
export const TARGET_BEST = TARGET_SHOTS * TARGET_RINGS[0].points;

export const DRIVE_YARDS = 290;
export const DRIVE_RINGS = [
  { yards: 8, points: 50 },
  { yards: 16, points: 25 },
  { yards: 25, points: 10 },
] as const;

/** Points for a ball that stops this many yards from a ring set's middle. */
export function ringPoints(rings: readonly { yards: number; points: number }[], fromMiddle: number): number {
  for (const ring of rings) if (fromMiddle <= ring.yards) return ring.points;
  return 0;
}

export const targetPoints = (fromMiddle: number): number => ringPoints(TARGET_RINGS, fromMiddle);

/** A Bullseye Drive's score: yards plus the ring bonus, or nothing if it is off the fairway and out of the rings. */
export function driveScore(yards: number, fromMiddle: number, onFairway: boolean): number {
  const bonus = ringPoints(DRIVE_RINGS, fromMiddle);
  if (!onFairway && bonus === 0) return 0;
  return Math.max(0, Math.round(yards)) + bonus;
}

/** Which of the three targets a shot (0 to 8) is at. */
export const targetOf = (shot: number): number => Math.min(TARGET_YARDS.length - 1, Math.floor(shot / SHOTS_PER_TARGET));

/** This week's wind for a challenge: the same for everyone, different each week and for each challenge. */
export function weeklyWind(kind: DailyKind, week: number): { mph: number; bearing: number } {
  const rng = Rng.fromString(`daily-${kind}-${week}`);
  return { mph: Math.round(rng.range(2, kind === "drive" ? 14 : 10)), bearing: rng.range(0, 360) };
}

export const DAILY_NAMES: Record<DailyKind, string> = { targets: "TARGET PRACTICE", drive: "BULLSEYE DRIVE" };
