/**
 * World frame: right-handed, x = east, y = up, z = south (so north is -z).
 * This matches Three.js conventions, so the renderer needs no conversion.
 * Azimuth is a compass bearing: 0 = north, increasing clockwise.
 */
export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export type ShotType = "full" | "putt";

/**
 * Everything needed to reproduce a shot. All fields are integers so that the
 * HUD, the simulation, storage and server validation see identical numbers.
 */
export interface ShotInput {
  readonly clubId: string;
  /** Aim bearing in hundredths of a degree. */
  readonly aimCdeg: number;
  /** 0–1000: thousandths of the club's full swing speed. */
  readonly powerMil: number;
  /** Swing path relative to the aim line, hundredths of a degree. Positive = in-to-out (to the right). */
  readonly pathCdeg: number;
  /** Club face relative to the swing path, hundredths of a degree. Positive = open (to the right). */
  readonly faceCdeg: number;
  /** 0–1000 contact quality. 1000 is a centred strike. */
  readonly strikeMil: number;
  readonly shotType: ShotType;
  /**
   * Optional: where on the ball it is struck, −1500 to 1500 (beyond ±1000 only with the Ball Control skill). Positive strikes
   * low on the ball for more backspin and a higher flight that bites;
   * negative strikes higher for less spin and a lower flight that runs.
   * Absent or 0 is a neutral strike.
   */
  readonly spinBiasMil?: number;
  /**
   * Optional: spin applied by the player while the ball is in the air, −1500
   * to 1500 (beyond ±1000 only with the Ball Control skill). It changes nothing about the flight; it takes effect at the first
   * landing. Negative releases the ball forward so it rolls out; positive
   * makes it check and, with enough backspin on the ball, spin back.
   */
  readonly landingSpinMil?: number;
}

/** Ball state the instant it leaves the club face. */
export interface LaunchConditions {
  readonly position: Vec3;
  readonly velocity: Vec3;
  /** Unit spin axis in the world frame. Stays fixed in flight (the ball is a gyroscope). */
  readonly spinAxis: Vec3;
  /** Spin rate in rad/s. */
  readonly spinRate: number;
}

export interface Environment {
  /** kg/m^3. 1.225 at sea level, 15 °C. Mountain courses will use less. */
  readonly airDensity: number;
  /** Wind velocity in m/s at 10 m above ground. x = toward east, z = toward south. */
  readonly windX: number;
  readonly windZ: number;
}

export const STANDARD_ENVIRONMENT: Environment = { airDensity: 1.225, windX: 0, windZ: 0 };

/** Terrain height in metres at a ground position. M2 supplies real course data. */
export type HeightFn = (x: number, z: number) => number;

export interface FlightResult {
  /** Flat array of [t, x, y, z] samples at a fixed interval, ending with the exact landing point. */
  readonly samples: Float64Array;
  readonly landing: {
    readonly position: Vec3;
    readonly velocity: Vec3;
    readonly spinRate: number;
    readonly time: number;
  };
  readonly stats: {
    /** Horizontal distance from launch to first ground contact, metres. */
    readonly carry: number;
    /** Maximum height above the launch point, metres. */
    readonly apex: number;
    /** Descent angle at landing, radians below horizontal. */
    readonly landAngle: number;
    /** Signed distance right (+) or left (−) of the aim line at landing, metres. */
    readonly offline: number;
    readonly hangTime: number;
  };
  /** False only if the safety time limit was reached before the ball came down. */
  readonly landed: boolean;
}
