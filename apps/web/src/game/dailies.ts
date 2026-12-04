/**
 * The daily challenges' rules and scoring (the server keeps the tries and the boards: 0008).
 *
 *   Longest Drive    one drive on this week's driving range (twelve, in turn: the engine's
 *                    courses/ranges.ts), no target. If it stops on the fairway (or the green at
 *                    the end of it), its score is every yard it went; anywhere else (rough,
 *                    sand, water, out of bounds) it scores nothing, as in a real long-drive
 *                    contest. Holed is an ace: the top score there is.
 *   Long Putt        one long putt across the second green, from a spot that is the same for
 *                    everyone all week. Nearest the cup wins; holed beats everything. Its score is
 *                    3,000 less the centimetres from the cup, so higher is better like the others.
 *
 * (Target Practice, nine balls at three bullseyes, was taken out on 4 Dec 2026: D-67.)
 *
 * The putt is played on Mana Springs' par 3. Each challenge has a wind that is the same for
 * everyone all week; on the ranges it blows hard, and gusts from try to try.
 */
import { Rng, rangeLayout, rangeOfWeek } from "@pgajam/engine";

export type DailyKind = "drive" | "putt";

/** The hole each is played on, by index: the range's one hole for the drive, Mana Springs' par 3 for the putt. */
export const DAILY_HOLE: Record<DailyKind, number> = { drive: 0, putt: 1 };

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

/** A Longest Drive's score: every yard it went if it stopped on the fairway (or green), otherwise nothing. */
export function driveScore(yards: number, onFairway: boolean): number {
  return onFairway ? Math.max(0, Math.min(DRIVE_ACE - 1, Math.round(yards))) : 0;
}
/** A hole in one on the range: the top score the server takes, above any drive. */
export const DRIVE_ACE = 700;

/** The driving range a week's Longest Drive is played on (0–11). */
export const rangeOf = (week: number): number => rangeOfWeek(week);

/** A try's gust: how much harder (or softer) than the week's wind it blows for this one drive, 0.75–1.4. */
export const gustOf = (seed: string): number => Rng.fromString(`gust-${seed}`).range(0.75, 1.4);

/** This week's wind for a challenge: the same for everyone, different each week and for each challenge. */
export function weeklyWind(kind: DailyKind, week: number): { mph: number; bearing: number } {
  const rng = Rng.fromString(`daily-${kind}-${week}`);
  // A putt feels no wind.
  if (kind === "putt") return { mph: 0, bearing: 0 };
  // The range's own wind (12–20 mph; the Wind Tunnel 24), a little up or down each week.
  const base = rangeLayout(rangeOfWeek(week)).wind;
  return { mph: Math.round(base * rng.range(0.8, 1.25)), bearing: rng.range(0, 360) };
}

export const DAILY_NAMES: Record<DailyKind, string> = { drive: "LONGEST DRIVE", putt: "LONG PUTT" };
