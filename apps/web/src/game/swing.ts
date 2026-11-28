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
    const path = deadzone(forwardAngle, 4) * 0.22;
    const bend = deadzone(forwardAngle - backAngle, 5) * 0.2;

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
      strikeMil: Math.round(1000 - Math.min(450, wobble * 22)),
    };
  }
}

/**
 * Classic three-press power gauge, in the style of PC golf games of the 2000s.
 *
 * Press once: the marker leaves the impact line and runs up the bar.
 * Press again: that is your power, and the marker turns back.
 * Press a third time as it crosses the impact line: that is your accuracy.
 * Early and the face is open (the ball leaks right); late and it is closed
 * (it pulls left). Let it run off the end and you get the worst of it.
 */
export class ClickMeter {
  /** How far past the impact line the marker runs before the swing happens on its own. */
  static readonly OVERRUN = 0.12;
  /** Half-width of the perfect-impact zone, in bar units. */
  static readonly SWEET = 0.022;

  stage: "idle" | "power" | "accuracy" = "idle";
  /** Marker position: 0 is the impact line, 1 is full power. */
  pos = 0;
  /** Power locked in by the second press. */
  power = 0;
  private direction = 1;
  private readonly speed = 1 / 1.2;

  /** Returns the swing on the third press. */
  press(): SwingOutcome | null {
    if (this.stage === "idle") {
      this.stage = "power";
      this.pos = 0;
      this.power = 0;
      this.direction = 1;
      return null;
    }
    if (this.stage === "power") {
      this.stage = "accuracy";
      this.power = Math.max(0.02, this.pos);
      this.direction = -1;
      return null;
    }
    return this.finish();
  }

  cancel(): void {
    this.stage = "idle";
    this.pos = 0;
    this.power = 0;
  }

  /** Advance the marker. Returns a swing if it ran off the end of the bar. */
  update(dt: number): SwingOutcome | null {
    if (this.stage === "idle") return null;
    this.pos += this.direction * this.speed * dt;
    if (this.stage === "power") {
      if (this.pos >= 1) {
        this.pos = 1;
        this.direction = -1;
      } else if (this.direction < 0 && this.pos <= 0) {
        this.cancel(); // never set a power: back to address
      }
      return null;
    }
    if (this.pos <= -ClickMeter.OVERRUN) {
      this.pos = -ClickMeter.OVERRUN;
      return this.finish();
    }
    return null;
  }

  private finish(): SwingOutcome {
    const raw = Math.max(-1, Math.min(1, this.pos / 0.1));
    const error = Math.abs(this.pos) <= ClickMeter.SWEET ? 0 : raw;
    const power = this.power;
    this.stage = "idle";
    return {
      powerMil: Math.round(power * 1000),
      pathCdeg: 0,
      faceCdeg: Math.round(error * 550),
      strikeMil: Math.round(1000 - Math.abs(error) * 320),
    };
  }
}
