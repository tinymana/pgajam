import type { Club } from "./clubs";
import { atan2, cos, sin } from "./dmath";
import type { Tuning } from "./tuning";
import type { LaunchConditions, ShotInput, Vec3 } from "./types";
import { CENTIDEGREE } from "./units";

/**
 * Impact: turns a swing into the ball's launch conditions.
 *
 * - Power scales club speed, and with it ball speed and spin.
 * - Strike quality costs ball speed.
 * - The ball starts mostly where the face points and curves away from the
 *   swing path: face open to the path tilts the spin axis so the ball bends
 *   right, closed bends it left. The lower the club's spin loft, the more a
 *   given face/path mismatch tilts the axis.
 */
/** Adjustments applied at impact: the lie, and any explicit HUD-visible modifier. */
export interface ImpactModifiers {
  readonly speedFactor: number;
  readonly spinFactor: number;
  readonly mishitScale: number;
}

export const NO_MODIFIERS: ImpactModifiers = { speedFactor: 1, spinFactor: 1, mishitScale: 1 };

export function computeLaunch(
  input: ShotInput,
  club: Club,
  position: Vec3,
  tuning: Tuning,
  mods: ImpactModifiers = NO_MODIFIERS,
): LaunchConditions {
  const power = clampUnit(input.powerMil / 1000);
  const strike = clampUnit(input.strikeMil / 1000);
  const miss = 1 - strike;

  let mishit = tuning.impact.mishitSpeedLoss * miss * miss * mods.mishitScale;
  if (mishit > 0.9) mishit = 0.9;
  const speed = club.ballSpeed * power * (1 - mishit) * tuning.impact.arcadeBallSpeedScale * mods.speedFactor;
  // Up to 1.5 either way: a full strike point (1) with the Ball Control skill's extra on top.
  let bias = (input.spinBiasMil ?? 0) / 1000;
  if (bias > 1.5) bias = 1.5;
  else if (bias < -1.5) bias = -1.5;
  const spinRate = club.spin * power * mods.spinFactor * (1 + tuning.impact.spinBiasSpin * bias);
  const launchAngle = club.launchAngle * (1 + tuning.impact.spinBiasLaunch * bias);

  const aim = input.aimCdeg * CENTIDEGREE;
  const path = input.pathCdeg * CENTIDEGREE;
  const faceToPath = input.faceCdeg * CENTIDEGREE;

  // Start direction: path plus the face's share of the face-to-path angle.
  const heading = aim + path + tuning.impact.faceShare * faceToPath;
  const fx = sin(heading);
  const fz = -cos(heading);

  const cl = cos(launchAngle);
  const sl = sin(launchAngle);
  const velocity: Vec3 = { x: speed * cl * fx, y: speed * sl, z: speed * cl * fz };

  // Pure backspin spins about the axis pointing to the player's right.
  // Tilting that axis toward the ground produces left-to-right curve.
  const tilt = atan2(faceToPath, club.spinLoft);
  const ct = cos(tilt);
  const st = sin(tilt);
  const rightX = -fz;
  const rightZ = fx;
  const spinAxis: Vec3 = { x: rightX * ct, y: -st, z: rightZ * ct };

  return { position, velocity, spinAxis, spinRate };
}

function clampUnit(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
