/**
 * Tuning data for the physics model.
 *
 * Everything that shapes how the ball behaves lives here as data, and the
 * engine version includes a hash of it. Changing any value changes the engine
 * version, so results can never silently be attributed to the wrong physics.
 */
export interface AeroTuning {
  /**
   * Drag coefficient = cd0 + cd1 * S + cdLowSpeed * max(0, 1 - speed / cdSpeedRef),
   * where S is the spin ratio (ball surface speed / air speed).
   */
  readonly cd0: number;
  readonly cd1: number;
  readonly cdLowSpeed: number;
  readonly cdSpeedRef: number;
  /** Lift coefficient = min(clMax, clRoot * sqrt(S) + clLinear * S). */
  readonly clRoot: number;
  readonly clLinear: number;
  readonly clMax: number;
  /** Spin decays as exp(-t / spinDecayTime). Seconds. */
  readonly spinDecayTime: number;
}

export interface ImpactTuning {
  /** Share of the start direction set by the face (the rest by the path). */
  readonly faceShare: number;
  /** Fraction of ball speed lost on the worst possible strike. */
  readonly mishitSpeedLoss: number;
  /**
   * Named arcade multiplier on ball speed (decision D-13). 1 = real-world
   * distances. Shown to nobody yet; changing it is a creative decision.
   */
  readonly arcadeBallSpeedScale: number;
}

export interface Tuning {
  readonly ball: { readonly mass: number; readonly radius: number };
  readonly gravity: number;
  /** Fixed integration step, seconds. */
  readonly timeStep: number;
  /** A trajectory sample is stored every this many steps. */
  readonly sampleEvery: number;
  /** Safety limit on simulated flight time, seconds. */
  readonly maxFlightTime: number;
  /** Wind reference height and the cap on its growth with height. */
  readonly windReferenceHeight: number;
  readonly windMaxFactor: number;
  readonly aero: AeroTuning;
  readonly impact: ImpactTuning;
}

export const TUNING: Tuning = {
  ball: { mass: 0.04593, radius: 0.021335 },
  gravity: 9.80665,
  timeStep: 0.004,
  sampleEvery: 5,
  maxFlightTime: 30,
  windReferenceHeight: 10,
  windMaxFactor: 1.35,
  // Fitted by tools/calibrate.ts against TrackMan PGA Tour averages. See docs/GOLF_ENGINE.md for the results table.
  aero: {
    cd0: 0.2414,
    cd1: 0.0888,
    cdLowSpeed: 0.9026,
    cdSpeedRef: 30.8394,
    clRoot: 0.4835,
    clLinear: 0.108,
    clMax: 0.2718,
    spinDecayTime: 49.4003,
  },
  impact: { faceShare: 0.85, mishitSpeedLoss: 0.18, arcadeBallSpeedScale: 1 },
};
