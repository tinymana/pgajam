import { DEGREE, MPH, RPM } from "./units";

/**
 * Club data.
 *
 * Reference launch conditions are TrackMan's published PGA Tour averages
 * (2019 dataset): ball speed, launch angle and spin for a full, centred swing.
 * The same dataset's carry, peak height and landing angle are kept alongside
 * as calibration targets — the flight model is tested against them.
 *
 * The gap, sand and lob wedges use estimated launch data (flagged), since the
 * dataset stops at the pitching wedge.
 */
export interface Club {
  readonly id: string;
  readonly name: string;
  /** Ball speed at full power with a centred strike, m/s. */
  readonly ballSpeed: number;
  /** Vertical launch angle, radians. */
  readonly launchAngle: number;
  /** Spin rate, rad/s. */
  readonly spin: number;
  /**
   * Spin loft, radians: the angle between where the face points and where the
   * club head is travelling. Lower spin loft means face/path errors tilt the
   * spin axis more, which is why a driver curves more than a wedge.
   */
  readonly spinLoft: number;
  /** Real-world reference results for a stock shot, used only by calibration tests. */
  readonly reference: { readonly carry: number; readonly apex: number; readonly landAngle: number };
  /** True when the launch data is an estimate rather than published measurements. */
  readonly estimated: boolean;
  /** The putter rolls the ball along the ground instead of launching it. */
  readonly putter: boolean;
}

function club(
  id: string,
  name: string,
  ballSpeedMph: number,
  launchDeg: number,
  spinRpm: number,
  spinLoftDeg: number,
  carryM: number,
  apexM: number,
  landDeg: number,
  estimated = false,
): Club {
  return {
    id,
    name,
    ballSpeed: ballSpeedMph * MPH,
    launchAngle: launchDeg * DEGREE,
    spin: spinRpm * RPM,
    spinLoft: spinLoftDeg * DEGREE,
    reference: { carry: carryM, apex: apexM, landAngle: landDeg * DEGREE },
    estimated,
    putter: false,
  };
}

//                 id     name       mph   launch  rpm   spinLoft  carry  apex  land
export const CLUBS: readonly Club[] = [
  club("1w", "Driver", 167, 10.9, 2686, 14, 251, 29, 38),
  club("3w", "3 Wood", 158, 9.2, 3655, 17, 222, 27, 43),
  club("5w", "5 Wood", 152, 9.4, 4350, 19, 210, 28, 47),
  club("hy", "Hybrid", 146, 10.2, 4437, 20, 206, 27, 47),
  club("3i", "3 Iron", 142, 10.4, 4630, 20, 194, 25, 46),
  club("4i", "4 Iron", 137, 11.0, 4836, 22, 186, 26, 48),
  club("5i", "5 Iron", 132, 12.1, 5361, 25, 177, 28, 49),
  club("6i", "6 Iron", 127, 14.1, 6231, 28, 167, 27, 50),
  club("7i", "7 Iron", 120, 16.3, 7097, 31, 157, 29, 50),
  club("8i", "8 Iron", 115, 18.1, 7998, 35, 146, 28, 50),
  club("9i", "9 Iron", 109, 20.4, 8647, 39, 135, 27, 51),
  club("pw", "Pitching Wedge", 102, 24.2, 9304, 43, 124, 27, 52),
  // Estimated: no published tour averages for these lofts.
  club("gw", "Gap Wedge", 93, 27, 9800, 47, 110, 26, 53, true),
  club("sw", "Sand Wedge", 85, 30, 10200, 51, 95, 25, 54, true),
  club("lw", "Lob Wedge", 77, 33, 10500, 55, 80, 24, 55, true),
  {
    id: "pt",
    name: "Putter",
    ballSpeed: 0,
    launchAngle: 0,
    spin: 0,
    spinLoft: 4 * DEGREE,
    reference: { carry: 0, apex: 0, landAngle: 0 },
    estimated: false,
    putter: true,
  },
];

export function getClub(id: string): Club {
  for (const c of CLUBS) if (c.id === id) return c;
  throw new Error(`Unknown club: ${id}`);
}
