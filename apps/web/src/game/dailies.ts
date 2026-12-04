/**
 * The daily challenges' rules and scoring (the server keeps the tries and the boards: 0008).
 *
 *   Longest Drive    one drive on this week's driving range (twelve, in turn: the engine's
 *                    courses/ranges.ts), no target. If it stops on the fairway (or the green at
 *                    the end of it), its score is every yard it went; anywhere else (rough,
 *                    sand, water, out of bounds) it scores nothing, as in a real long-drive
 *                    contest. Holed is an ace: the top score there is.
 *   Long Putt        HORSE on a giant green, a new one each week (the engine's courses/putting.ts).
 *                    Pick any spot on it and putt: holed, the score is its length in tenths of a
 *                    foot; missed, 0. The longest holed putt of the week takes the pot (the
 *                    server's 0012: a 100 rep entry a try, 1,000 from the house, rolled over if
 *                    nobody holes one), and golfers can back each other with rep.
 *
 * (Target Practice, nine balls at three bullseyes, was taken out on 4 Dec 2026: D-67.)
 *
 * The drive has a wind that is the same for everyone all week; it blows hard, and gusts from try
 * to try. The putt feels none.
 */
import { Rng, rangeLayout, rangeOfWeek } from "@pgajam/engine";

export type DailyKind = "drive" | "putt";

/** The hole each is played on, by index: the one hole of the range, and of the giant green. */
export const DAILY_HOLE: Record<DailyKind, number> = { drive: 0, putt: 0 };

/** Long Putt (HORSE): what a counted try puts in the week's pot, in rep (the server's teejam_putt_entry). */
export const PUTT_ENTRY = 100;
/** The nearest to the cup a spot may be picked, in feet. */
export const PUTT_MIN_FEET = 10;
/** A Long Putt's score: its length in tenths of a foot if holed (50.1 ft is 501), 0 if missed. */
export const puttScore = (feet: number, holed: boolean): number => (holed ? Math.max(0, Math.min(3000, Math.round(feet * 10))) : 0);
/** A Long Putt score as shown: "50.1 FT", or "MISSED". */
export const puttShown = (score: number): string => (score > 0 ? `${(score / 10).toFixed(1)} FT` : "MISSED");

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
