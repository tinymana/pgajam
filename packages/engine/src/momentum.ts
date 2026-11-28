import { YARD } from "./units";

/**
 * Momentum: Heating Up, On Fire, Ice Cold.
 *
 * Pure bookkeeping from hole results. The only gameplay effect is the On Fire
 * carry bonus, which is passed into the shot explicitly and shown on the HUD.
 * Thresholds follow the master prompt; expiry and cross-round behaviour are
 * provisional pending decisions D-01 and D-02.
 */
export type MomentumLevel = "none" | "heating" | "fire";

export interface MomentumState {
  readonly birdieStreak: number;
  readonly eagleStreak: number;
  readonly coldStreak: number;
}

export const NO_MOMENTUM: MomentumState = { birdieStreak: 0, eagleStreak: 0, coldStreak: 0 };

/** Update after a hole. scoreToPar: −1 birdie, −2 eagle, +1 bogey… */
export function momentumAfterHole(state: MomentumState, scoreToPar: number): MomentumState {
  return {
    birdieStreak: scoreToPar <= -1 ? state.birdieStreak + 1 : 0,
    eagleStreak: scoreToPar <= -2 ? state.eagleStreak + 1 : 0,
    coldStreak: scoreToPar >= 1 ? state.coldStreak + 1 : 0,
  };
}

export function momentumLevel(state: MomentumState): MomentumLevel {
  if (state.eagleStreak >= 2 || state.birdieStreak >= 3) return "fire";
  if (state.eagleStreak >= 1 || state.birdieStreak >= 2) return "heating";
  return "none";
}

export function isIceCold(state: MomentumState): boolean {
  return state.coldStreak >= 2;
}

export const ON_FIRE_CARRY_YARDS = 5;

/** Extra carry in metres for the current momentum. Zero unless On Fire. */
export function momentumCarryBonus(state: MomentumState): number {
  return momentumLevel(state) === "fire" ? ON_FIRE_CARRY_YARDS * YARD : 0;
}
