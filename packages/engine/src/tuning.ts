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
  /** How much of a swing's path and face error reaches a putt's starting line, 0 to 1. */
  readonly puttErrorShare: number;
  /** Fraction of ball speed lost on the worst possible strike. */
  readonly mishitSpeedLoss: number;
  /**
   * Named arcade multiplier on ball speed (decision D-13). 1 = real-world
   * distances. Shown to nobody yet; changing it is a creative decision.
   */
  readonly arcadeBallSpeedScale: number;
  /** Full spin bias changes backspin by this fraction, and launch angle by spinBiasLaunch. */
  readonly spinBiasSpin: number;
  readonly spinBiasLaunch: number;
}

/** How a surface treats the ball. Indexed by SURFACE id. */
export interface SurfaceTuning {
  /** Fraction of vertical speed kept on a gentle bounce. */
  readonly restitution: number;
  /** How much forward speed the turf takes on a steep landing (0 = none, 1 = all). */
  readonly grab: number;
  /** How strongly backspin checks the ball on landing. */
  readonly check: number;
  /** Rolling deceleration as a multiple of gravity. */
  readonly rolling: number;
  /** Extra resistance for a fast-moving ball: deceleration is multiplied by (1 + speed * drag). */
  readonly drag: number;
  /** Ball-speed range kept when hitting out of this lie (min, max), and spin kept. */
  readonly lieSpeedMin: number;
  readonly lieSpeedMax: number;
  readonly lieSpin: number;
  /** Multiplier on the mishit penalty from this lie. */
  readonly lieMishit: number;
}

export interface GroundTuning {
  /** Higher = bounces stay lively at high impact speed. Metres per second. */
  readonly softness: number;
  /** Below this rebound speed the ball stops bouncing and rolls. */
  readonly minBounceSpeed: number;
  readonly maxBounces: number;
  /** Rolling stops below this speed if the slope cannot keep it moving. */
  readonly stopSpeed: number;
  readonly maxRollTime: number;
  /** Cup radius and the fastest dead-centre speed that still drops, m/s. */
  readonly cupRadius: number;
  readonly cupMaxSpeed: number;
  /**
   * The flagstick, which is in the hole for every shot except a putt. A ball passing within
   * pinRadius of it (stick plus ball), below pinHeight, strikes it: it keeps pinRestitution of its
   * speed straight back off the stick and pinKeep of its speed along and past it.
   */
  /**
   * Trees. When treesBlock is on, a ball that enters a crown keeps (1 - density x crownGrab) of its
   * speed and is turned downward; one that meets a trunk or a solid plant comes back off it with
   * trunkRestitution of its speed straight back and trunkKeep along.
   */
  readonly treesBlock: boolean;
  readonly crownGrab: number;
  readonly trunkRestitution: number;
  readonly trunkKeep: number;
  readonly pinRadius: number;
  readonly pinHeight: number;
  readonly pinRestitution: number;
  readonly pinKeep: number;
  /** Putter: ball speed at full power, m/s. */
  readonly putterMaxSpeed: number;
  /** In-air spin: full "roll" multiplies forward speed after the first landing by 1 + landingRoll. */
  readonly landingRoll: number;
  /**
   * In-air spin: full "spin back" multiplies forward speed after the first landing by
   * 1 − landingSpinBack × grip, where grip is how much backspin the ball still carries
   * (its surface speed over landingSpinRef, capped at 1). Below zero the ball comes back.
   */
  readonly landingSpinBack: number;
  readonly landingSpinRef: number;
  /**
   * A ball landing on a green can't skid on at speed: its forward speed after each landing there is
   * eased toward this, m/s (v ÷ ⁴√(1 + (v / cap)⁴): below the cap nearly unchanged, far above it
   * close to the cap). Before it, a low approach could run 70 m on a green, and roll added in the
   * air made that worse.
   */
  readonly greenRunCap: number;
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
  readonly ground: GroundTuning;
  readonly surfaces: readonly SurfaceTuning[];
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
  impact: { puttErrorShare: 0.35, faceShare: 0.85, mishitSpeedLoss: 0.18, arcadeBallSpeedScale: 1, spinBiasSpin: 0.4, spinBiasLaunch: 0.14 },
  ground: {
    softness: 12,
    minBounceSpeed: 0.6,
    maxBounces: 10,
    stopSpeed: 0.04,
    maxRollTime: 45,
    cupRadius: 0.085,
    treesBlock: true,
    crownGrab: 0.85,
    trunkRestitution: 0.4,
    trunkKeep: 0.6,
    pinRadius: 0.05,
    pinHeight: 2.1,
    pinRestitution: 0.3,
    pinKeep: 0.55,
    cupMaxSpeed: 2.2,
    putterMaxSpeed: 7,
    landingRoll: 0.9,
    landingSpinBack: 1.7,
    landingSpinRef: 14,
    greenRunCap: 5,
  },
  // Order matches SURFACE ids: tee, fairway, fringe, green, rough, sand, water, out of bounds.
  surfaces: [
    { restitution: 0.33, grab: 0.6, check: 0.5, rolling: 0.2, drag: 0.22, lieSpeedMin: 1, lieSpeedMax: 1, lieSpin: 1, lieMishit: 1 },
    { restitution: 0.33, grab: 0.6, check: 0.5, rolling: 0.2, drag: 0.22, lieSpeedMin: 1, lieSpeedMax: 1, lieSpin: 1, lieMishit: 1 },
    { restitution: 0.3, grab: 0.55, check: 0.9, rolling: 0.1, drag: 0.15, lieSpeedMin: 1, lieSpeedMax: 1, lieSpin: 1, lieMishit: 1 },
    { restitution: 0.3, grab: 0.55, check: 1.3, rolling: 0.056, drag: 0.08, lieSpeedMin: 1, lieSpeedMax: 1, lieSpin: 1, lieMishit: 1 },
    { restitution: 0.18, grab: 0.8, check: 0.6, rolling: 0.5, drag: 0.3, lieSpeedMin: 0.82, lieSpeedMax: 0.94, lieSpin: 0.6, lieMishit: 1.5 },
    { restitution: 0.05, grab: 0.95, check: 1, rolling: 0.9, drag: 0.5, lieSpeedMin: 0.8, lieSpeedMax: 0.88, lieSpin: 0.8, lieMishit: 2.5 },
    { restitution: 0, grab: 1, check: 1, rolling: 1, drag: 0, lieSpeedMin: 1, lieSpeedMax: 1, lieSpin: 1, lieMishit: 1 },
    { restitution: 0.18, grab: 0.8, check: 0.6, rolling: 0.5, drag: 0.3, lieSpeedMin: 0.82, lieSpeedMax: 0.94, lieSpin: 0.6, lieMishit: 1.5 },
  ],
};
