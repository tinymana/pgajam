/**
 * Mouse swing interpreter.
 *
 * Hold the mouse button, pull back to load the backswing, then push forward
 * through the ball. This module turns that gesture into the numbers the
 * engine understands; the engine never sees the mouse.
 *
 *  - How far you pull back sets the power available.
 *  - How briskly you push through adds the last part of it.
 *  - The line of the forward stroke is the swing path.
 *  - Bending the stroke (back on one line, through on another) turns the
 *    face relative to the path, which curves the ball.
 *  - A wobbly forward stroke is a poor strike.
 */
export interface SwingSettings {
  /** Pixels of pull-back for a full backswing. */
  backFull: number;
  /** Forward speed in px/ms that counts as a full-speed stroke. */
  speedFull: number;
}

export const DEFAULT_SWING: SwingSettings = { backFull: 230, speedFull: 1.5 };

export interface SwingOutcome {
  powerMil: number;
  pathCdeg: number;
  faceCdeg: number;
  strikeMil: number;
}

export type SwingStage = "idle" | "back" | "forward";

const DEG = 180 / Math.PI;

function deadzone(angle: number, zone: number): number {
  if (angle > zone) return angle - zone;
  if (angle < -zone) return angle + zone;
  return 0;
}

export class SwingTracker {
  /** Widens the straight-swing tolerance; above 1 while On Fire. */
  sweetScale = 1;
  stage: SwingStage = "idle";
  /** 0–1 backswing loaded so far. */
  back = 0;

  private x = 0;
  private y = 0; // positive = pulled back (toward the player)
  private bottomX = 0;
  private bottomY = 0;
  private forwardStart = 0;
  private readonly forward: { x: number; y: number }[] = [];

  constructor(public settings: SwingSettings = DEFAULT_SWING) {}

  begin(): void {
    this.stage = "back";
    this.back = 0;
    this.x = 0;
    this.y = 0;
    this.bottomX = 0;
    this.bottomY = 0;
    this.forward.length = 0;
  }

  cancel(): void {
    this.stage = "idle";
    this.back = 0;
  }

  /** Feed a mouse movement. Returns the swing once the club passes through the ball. */
  move(dx: number, dy: number, timeMs: number, putter: boolean): SwingOutcome | null {
    if (this.stage === "idle") return null;
    this.x += dx;
    this.y += dy;
    if (this.stage === "back") {
      if (this.y > this.bottomY) {
        this.bottomY = this.y;
        this.bottomX = this.x;
        this.back = Math.min(1, this.bottomY / this.settings.backFull);
      } else if (this.bottomY > 14 && this.bottomY - this.y > 10) {
        this.stage = "forward";
        this.forwardStart = timeMs;
        this.forward.length = 0;
        this.forward.push({ x: this.bottomX, y: this.bottomY });
      }
      return null;
    }
    this.forward.push({ x: this.x, y: this.y });
    // Impact when the stroke has come back through where it started.
    if (this.y <= 0 || this.bottomY - this.y >= this.bottomY * 0.95) return this.finish(timeMs, putter);
    return null;
  }

  /** Releasing the button mid-stroke hits the ball if the forward stroke is under way. */
  release(timeMs: number, putter: boolean): SwingOutcome | null {
    if (this.stage === "forward" && this.bottomY - this.y > 24) return this.finish(timeMs, putter);
    this.cancel();
    return null;
  }

  private finish(timeMs: number, putter: boolean): SwingOutcome {
    const travelX = this.x - this.bottomX;
    const travelY = this.bottomY - this.y;
    const travel = Math.hypot(travelX, travelY);
    const elapsed = Math.max(1, timeMs - this.forwardStart);
    const speed = Math.min(1, travel / elapsed / this.settings.speedFull);
    const back = this.back;

    // Forward stroke angle, and the angle of the line the backswing was taken on (both: 0 = straight).
    const forwardAngle = Math.atan2(travelX, travelY) * DEG;
    const backAngle = Math.atan2(-this.bottomX, this.bottomY) * DEG;
    const path = deadzone(forwardAngle, 4 * this.sweetScale) * 0.22;
    const bend = deadzone(forwardAngle - backAngle, 5 * this.sweetScale) * 0.2;

    // Strike quality: how far the forward stroke wandered off a straight line.
    let wobble = 0;
    if (travel > 1) {
      for (const p of this.forward) {
        const cross = Math.abs((p.x - this.bottomX) * travelY - (this.bottomY - p.y) * travelX) / travel;
        wobble += cross * cross;
      }
      wobble = Math.sqrt(wobble / this.forward.length);
    }

    const speedShare = putter ? 0.08 : 0.26;
    const power = back * (1 - speedShare + speedShare * speed);
    this.stage = "idle";
    this.back = 0;
    return {
      powerMil: Math.round(Math.max(0.02, Math.min(1, power)) * 1000),
      pathCdeg: Math.round(Math.max(-8, Math.min(8, path)) * 100),
      faceCdeg: Math.round(Math.max(-8, Math.min(8, -bend)) * 100),
      strikeMil: Math.round(1000 - Math.min(450, (wobble * 22) / this.sweetScale)),
    };
  }
}

/**
 * Three-press meter: an alternative to the mouse swing for trackpads and
 * players who prefer it. Press once to start, again to set power, again to
 * set accuracy.
 */
/** Normal half-width of the click meter's sweet spot. */
const SWEET = 0.07;

export class ClickMeter {
  /** Widens the sweet spot; above 1 while On Fire. */
  sweetScale = 1;
  /** How fast the accuracy sweep runs against the standard; above 1 for a golfer still earning their Touch. */
  speed = 1;
  stage: "idle" | "power" | "accuracy" = "idle";
  power = 0;
  accuracy = 0;
  private t = 0;

  /** Half-width of the sweet spot on the accuracy sweep (−1 to 1). */
  get sweet(): number {
    return SWEET * this.sweetScale;
  }

  press(): SwingOutcome | null {
    if (this.stage === "idle") {
      this.stage = "power";
      this.t = 0;
      this.power = 0;
      return null;
    }
    if (this.stage === "power") {
      this.stage = "accuracy";
      this.t = 0;
      this.accuracy = -1;
      return null;
    }
    this.stage = "idle";
    const a = Math.abs(this.accuracy) < this.sweet ? 0 : this.accuracy;
    return {
      powerMil: Math.round(Math.max(0.02, this.power) * 1000),
      pathCdeg: 0,
      faceCdeg: Math.round(a * 550),
      strikeMil: Math.round(1000 - Math.abs(a) * 320),
    };
  }

  cancel(): void {
    this.stage = "idle";
    this.power = 0;
  }

  update(dt: number): void {
    if (this.stage === "idle") return;
    this.t += dt;
    if (this.stage === "power") {
      const phase = (this.t / 1.25) % 2;
      this.power = phase < 1 ? phase : 2 - phase;
    } else {
      const phase = ((this.t * this.speed) / 0.85) % 2;
      this.accuracy = (phase < 1 ? phase : 2 - phase) * 2 - 1;
    }
  }
}

/** A perfect swing: dead straight and cleanly struck. This is what builds toward On Fire. */
export function isPerfect(outcome: SwingOutcome): boolean {
  return outcome.faceCdeg === 0 && outcome.pathCdeg === 0 && outcome.strikeMil >= 940;
}

/**
 * A swing in words and figures, for the read-out after it. `path` is where the push went, from -1
 * (hard left) to +1 (hard right); inside the forgiving zone it is exactly 0.
 */
export function readSwing(outcome: SwingOutcome, putter: boolean): { path: number; strike: number; power: number; verdict: string; perfect: boolean } {
  const perfect = isPerfect(outcome);
  const path = outcome.pathCdeg / 800;
  const strike = Math.round(outcome.strikeMil / 10);
  const said: string[] = [];
  if (outcome.pathCdeg !== 0) said.push(`${outcome.pathCdeg > 0 ? "PUSHED RIGHT" : "PULLED LEFT"} ${(Math.abs(outcome.pathCdeg) / 100).toFixed(1)}°`);
  // The face turns when the stroke goes back on one line and through on another.
  if (outcome.faceCdeg !== 0) said.push(outcome.faceCdeg > 0 ? "FACE OPEN · BENDS RIGHT" : "FACE SHUT · BENDS LEFT");
  if (outcome.strikeMil < 940) said.push(outcome.strikeMil < 700 ? "WOBBLY STRIKE" : "A LITTLE WOBBLY");
  const verdict = perfect && !putter ? "PERFECT · STRAIGHT AND CLEAN" : said.length === 0 ? "STRAIGHT AND CLEAN" : said.join(" · ");
  return { path, strike, power: Math.round(outcome.powerMil / 10), verdict, perfect };
}
