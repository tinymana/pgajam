/**
 * Traits: what a golfer has earned by playing, and what it gives them at the controls.
 *
 * Traits change how forgiving the swing input is and how much the game shows. They never change
 * how a struck ball flies: the same swing input always produces the same shot.
 *
 *   Touch   earned by perfect swings. Sets the width of the sweet spot and, at low levels, how
 *           fast the click meter's accuracy sweep runs. Level 6 is the standard feel.
 *   Vision  earned by holes played. Sets how far the putting aim line reaches toward the hole.
 */

/** Perfect swings needed to reach each Touch level (level 1 needs none). */
export const TOUCH_STEPS = [0, 10, 25, 45, 70, 100, 140, 190, 250, 320];
/** Holes played needed to reach each Vision level. */
export const VISION_STEPS = [0, 5, 12, 24, 40];

export interface TraitLevel {
  level: number;
  max: number;
  /** How much has been earned, and how much the next level needs. `next` is null at the top level. */
  have: number;
  next: number | null;
}

function levelFor(steps: readonly number[], have: number): TraitLevel {
  let level = 1;
  for (let i = 1; i < steps.length; i++) if (have >= steps[i]!) level = i + 1;
  return { level, max: steps.length, have, next: steps[level] ?? null };
}

export const touchLevel = (perfects: number): TraitLevel => levelFor(TOUCH_STEPS, perfects);
export const visionLevel = (holes: number): TraitLevel => levelFor(VISION_STEPS, holes);

/** Sweet-spot width against the standard: 0.70 at Touch 1, 1.00 at Touch 6, 1.15 at Touch 10. */
export function touchSweet(level: number): number {
  const l = Math.max(1, Math.min(10, level));
  return l <= 6 ? 0.7 + (l - 1) * 0.06 : 1 + (l - 6) * 0.0375;
}

/** How fast the click meter's accuracy sweep runs against the standard: 1.20 at Touch 1, easing to 1.00 at Touch 6. */
export function touchMeterSpeed(level: number): number {
  const l = Math.max(1, Math.min(10, level));
  return l >= 6 ? 1 : 1.2 - (l - 1) * 0.04;
}

/** How much of the way to the hole the putting aim line reaches: 0.40 at Vision 1, all of it at Vision 5. */
export function visionShare(level: number): number {
  return [0.4, 0.55, 0.7, 0.85, 1][Math.max(1, Math.min(5, level)) - 1]!;
}
