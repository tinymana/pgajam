/**
 * The daily challenges' rules and scoring (the server keeps the tries and the boards: 0008).
 *
 *   Longest Drive    one drive down the long par 5, no target. If it stops on the fairway, its
 *                    score is every yard it went; anywhere else (rough, sand, water, out of
 *                    bounds) it scores nothing, as in a real long-drive contest.
 *   Long Putt        one long putt across the second green, from a spot that is the same for
 *                    everyone all week. Nearest the cup wins; holed beats everything. Its score is
 *                    3,000 less the centimetres from the cup, so higher is better like the others.
 *
 * (Target Practice, nine balls at three bullseyes, was taken out on 4 Dec 2026: D-67.)
 *
 * The drive is played on the third hole of Mana Springs (the long par 5), the putt on the par 3,
 * each in a wind that is the same for everyone all week.
 */
import { Rng } from "@pgajam/engine";

export type DailyKind = "drive" | "putt";

/** The hole each is played on (Mana Springs, by index). */
export const DAILY_HOLE: Record<DailyKind, number> = { drive: 2, putt: 1 };

/** Long Putt: how far out the week's putt starts, in feet (the same for everyone all week). */
export function puttFeet(week: number): number {
  return 35 + Math.floor(Rng.fromString(`daily-putt-feet-${week}`).range(0, 30));
}
/** The direction from the cup the week's putt starts, in radians. */
export const puttBearing = (week: number): number => Rng.fromString(`daily-putt-bearing-${week}`).range(0, Math.PI * 2);
export const PUTT_BEST = 3000;
/** A putt's score from how far from the cup it stopped (centimetres; 0 holed). */
export const puttScore = (cm: number): number => Math.max(0, PUTT_BEST - Math.round(cm));
/** Centimetres from the cup, back from a score. */
export const puttCm = (score: number): number => Math.max(0, PUTT_BEST - score);

/** Longest Drive: how far down the hole the drive is first aimed (no target is painted; it only sets the aim). */
export const DRIVE_AIM_YARDS = 290;

/** A Longest Drive's score: every yard it went if it stopped on the fairway, otherwise nothing. */
export function driveScore(yards: number, onFairway: boolean): number {
  return onFairway ? Math.max(0, Math.round(yards)) : 0;
}

/** This week's wind for a challenge: the same for everyone, different each week and for each challenge. */
export function weeklyWind(kind: DailyKind, week: number): { mph: number; bearing: number } {
  const rng = Rng.fromString(`daily-${kind}-${week}`);
  // A putt feels no wind.
  if (kind === "putt") return { mph: 0, bearing: 0 };
  return { mph: Math.round(rng.range(2, 14)), bearing: rng.range(0, 360) };
}

export const DAILY_NAMES: Record<DailyKind, string> = { drive: "LONGEST DRIVE", putt: "LONG PUTT" };
