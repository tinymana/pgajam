import type { HoleData, Point2 } from "./course";
import type { ShotResult } from "./shot";

/**
 * Stroke-play bookkeeping for one hole. Pure and deterministic so the server
 * can replay a round from its shot inputs and arrive at the same score.
 */
export interface HoleState {
  readonly hole: HoleData;
  readonly strokes: number;
  readonly penalties: number;
  readonly ball: Point2;
  readonly complete: boolean;
  /** True if the hole ended by reaching the stroke limit rather than holing out. */
  readonly pickedUp: boolean;
}

/** Strokes at which the player picks up: keeps arcade rounds moving. */
export function strokeLimit(par: number): number {
  return par + 4;
}

export function startHole(hole: HoleData): HoleState {
  return { hole, strokes: 0, penalties: 0, ball: hole.tee, complete: false, pickedUp: false };
}

/**
 * Apply a finished shot. Water and out of bounds cost one penalty stroke and
 * the ball is replayed from where it was.
 */
export function applyShot(state: HoleState, result: ShotResult): HoleState {
  if (state.complete) return state;
  let strokes = state.strokes + 1;
  let penalties = state.penalties;
  let ball = state.ball;
  let complete = false;

  if (result.outcome === "holed") {
    complete = true;
    ball = state.hole.pin;
  } else if (result.outcome === "water" || result.outcome === "ob") {
    strokes += 1;
    penalties += 1;
  } else {
    ball = { x: result.final.x, z: result.final.z };
  }

  const limit = strokeLimit(state.hole.par);
  let pickedUp = false;
  if (!complete && strokes >= limit) {
    strokes = limit;
    complete = true;
    pickedUp = true;
  }
  return { hole: state.hole, strokes, penalties, ball, complete, pickedUp };
}

export function scoreName(strokes: number, par: number): string {
  if (strokes === 1) return "HOLE IN ONE";
  const d = strokes - par;
  if (d <= -3) return "ALBATROSS";
  if (d === -2) return "EAGLE";
  if (d === -1) return "BIRDIE";
  if (d === 0) return "PAR";
  if (d === 1) return "BOGEY";
  if (d === 2) return "DOUBLE BOGEY";
  if (d === 3) return "TRIPLE BOGEY";
  return `+${d}`;
}
