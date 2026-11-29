import { YARD } from "./units";

/**
 * Momentum: Heating Up, On Fire, Ice Cold.
 *
 * Pure bookkeeping from shot and hole results. Built for three-hole rounds, so
 * it moves quickly (creative director's call, superseding the master prompt's
 * birdie-streak thresholds):
 *
 * - Two perfect full swings in a row: Heating Up. Three: On Fire.
 * - An eagle, or two birdies in a row, also lights the fire. One birdie heats up.
 * - On Fire lasts as long as every full swing is perfect. The first swing that
 *   misses the sweet spot puts it out.
 * - Putts neither build nor use it up.
 * - A bogey or worse resets everything; only par or better keeps what was built.
 *
 * On Fire has two effects, both passed into the shot explicitly and shown on
 * the HUD: extra carry, and a wider accuracy sweet spot.
 */
export type MomentumLevel = "none" | "heating" | "fire";

export interface MomentumState {
  /** Perfect full swings in a row. */
  readonly perfectStreak: number;
  /** Above zero while On Fire. (Kept as a count for saved states; it no longer runs down.) */
  readonly fireShots: number;
  readonly birdieStreak: number;
  readonly coldStreak: number;
}

export const NO_MOMENTUM: MomentumState = { perfectStreak: 0, fireShots: 0, birdieStreak: 0, coldStreak: 0 };

export const PERFECTS_TO_HEAT = 2;
export const PERFECTS_TO_FIRE = 3;
export const FIRE_SHOTS = 3;
export const ON_FIRE_CARRY_YARDS = 5;
/** How many times wider the accuracy sweet spot is while On Fire. */
export const ON_FIRE_SWEET_SCALE = 2.4;

/** Update after a full swing (not a putt). `perfect`: the swing landed in the accuracy sweet spot. */
export function momentumAfterShot(state: MomentumState, perfect: boolean): MomentumState {
  if (!perfect) return { ...state, perfectStreak: 0, fireShots: 0 };
  const perfectStreak = state.perfectStreak + 1;
  const lit = state.fireShots > 0 || perfectStreak >= PERFECTS_TO_FIRE;
  return { ...state, perfectStreak, fireShots: lit ? FIRE_SHOTS : 0 };
}

/** Update after a hole. scoreToPar: −1 birdie, −2 eagle, +1 bogey… */
export function momentumAfterHole(state: MomentumState, scoreToPar: number): MomentumState {
  // A bogey or worse wipes the slate: no heat, no fire, no streak carried on. Only par or better keeps it.
  if (scoreToPar >= 1) return { perfectStreak: 0, fireShots: 0, birdieStreak: 0, coldStreak: state.coldStreak + 1 };
  const birdieStreak = scoreToPar <= -1 ? state.birdieStreak + 1 : 0;
  const lit = scoreToPar <= -2 || birdieStreak >= 2;
  return {
    perfectStreak: state.perfectStreak,
    fireShots: lit && state.fireShots < FIRE_SHOTS ? FIRE_SHOTS : state.fireShots,
    birdieStreak,
    coldStreak: scoreToPar >= 1 ? state.coldStreak + 1 : 0,
  };
}

export function momentumLevel(state: MomentumState): MomentumLevel {
  if (state.fireShots > 0) return "fire";
  if (state.perfectStreak >= PERFECTS_TO_HEAT || state.birdieStreak >= 1) return "heating";
  return "none";
}

export function isIceCold(state: MomentumState): boolean {
  return state.coldStreak >= 2;
}

/** Extra carry in metres for the current momentum. Zero unless On Fire. */
export function momentumCarryBonus(state: MomentumState): number {
  return momentumLevel(state) === "fire" ? ON_FIRE_CARRY_YARDS * YARD : 0;
}

/** Width of the accuracy sweet spot relative to normal. One unless On Fire. */
export function momentumSweetScale(state: MomentumState): number {
  return momentumLevel(state) === "fire" ? ON_FIRE_SWEET_SCALE : 1;
}
