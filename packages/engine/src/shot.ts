import { getClub, type Club } from "./clubs";
import { SURFACE, type Point2, type SurfaceId, type Terrain } from "./course";
import { cos, sin } from "./dmath";
import { simulateFlight } from "./flight";
import { computeLaunch, type ImpactModifiers } from "./impact";
import { Rng } from "./rng";
import { TUNING, type Tuning } from "./tuning";
import { STANDARD_ENVIRONMENT, type Environment, type ShotInput } from "./types";
import { CENTIDEGREE } from "./units";
import { ENGINE_VERSION } from "./version";

/**
 * A complete shot: impact, flight, every bounce, the roll, and where it ends
 * up — resolved in one synchronous call. The renderer plays the returned
 * trajectory back; nothing it does can change the result.
 */
export interface ShotContext {
  /** Where the ball lies. */
  readonly ball: Point2;
  /** The hole being played. */
  readonly pin: Point2;
  readonly env: Environment;
  /**
   * Explicit, HUD-visible extra carry in metres (the On Fire bonus). This is
   * the only way presentation-layer state can influence a shot.
   */
  readonly carryBonus: number;
  /** Seed for the bounded randomness of a bad lie. */
  readonly seed: number;
}

/** "pin": the ball struck the flagstick. */
export type ShotEventType = "launch" | "land" | "bounce" | "roll" | "water" | "ob" | "holed" | "rest" | "pin";

export interface ShotEvent {
  readonly type: ShotEventType;
  readonly t: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export type ShotOutcome = "rest" | "holed" | "water" | "ob";

export interface ShotResult {
  /** Flat [t, x, y, z] samples covering flight, bounces and roll. */
  readonly samples: Float64Array;
  readonly events: readonly ShotEvent[];
  readonly outcome: ShotOutcome;
  readonly final: { readonly x: number; readonly y: number; readonly z: number; readonly surface: SurfaceId };
  readonly startSurface: SurfaceId;
  readonly stats: {
    /** Distance to first landing (0 for putts), metres. */
    readonly carry: number;
    /** Straight-line distance from start to finish, metres. */
    readonly total: number;
    readonly apex: number;
    /** Right (+) or left (−) of the aim line at rest, metres. */
    readonly offline: number;
    /** Remaining distance to the pin, metres. */
    readonly toPin: number;
    /** Total time the ball is in motion, seconds. */
    readonly duration: number;
  };
  readonly engineVersion: string;
}

const carryCache = new Map<string, number>();
const flatGround = (): number => 0;

/** Carry of a full, centred shot on flat ground in still air. Used by the HUD, the bot and the carry bonus. */
export function fullCarry(club: Club, tuning: Tuning = TUNING): number {
  if (club.putter) return 0;
  const key = club.id;
  const hit = tuning === TUNING ? carryCache.get(key) : undefined;
  if (hit !== undefined) return hit;
  const input: ShotInput = { clubId: club.id, aimCdeg: 0, powerMil: 1000, pathCdeg: 0, faceCdeg: 0, strikeMil: 1000, shotType: "full" };
  const launch = computeLaunch(input, club, { x: 0, y: 0, z: 0 }, tuning);
  const carry = simulateFlight(launch, STANDARD_ENVIRONMENT, flatGround, tuning).stats.carry;
  if (tuning === TUNING) carryCache.set(key, carry);
  return carry;
}

const STOCK: Omit<ShotInput, "clubId"> = { aimCdeg: 0, powerMil: 1000, pathCdeg: 0, faceCdeg: 0, strikeMil: 1000, shotType: "full" };
const sensitivityCache = new Map<string, number>();

/**
 * Ball-speed multiplier that adds `bonus` metres of carry to this club's full
 * shot. Measured from the flight model itself rather than assumed, so the
 * bonus is about the same number of yards for every club.
 */
function carryBonusFactor(club: Club, bonus: number, tuning: Tuning): number {
  const base = fullCarry(club, tuning);
  let sensitivity = tuning === TUNING ? sensitivityCache.get(club.id) : undefined;
  if (sensitivity === undefined) {
    const faster = computeLaunch({ clubId: club.id, ...STOCK }, club, { x: 0, y: 0, z: 0 }, tuning, {
      speedFactor: 1.02,
      spinFactor: 1,
      mishitScale: 1,
    });
    const gained = simulateFlight(faster, STANDARD_ENVIRONMENT, flatGround, tuning).stats.carry - base;
    sensitivity = gained / 0.02; // metres of carry per unit of speed factor
    if (tuning === TUNING) sensitivityCache.set(club.id, sensitivity);
  }
  return 1 + bonus / sensitivity;
}

/** Distance a putt of the given power rolls on a flat green, metres. */
export function puttDistance(powerMil: number, tuning: Tuning = TUNING): number {
  const v = (tuning.ground.putterMaxSpeed * powerMil) / 1000;
  const green = tuning.surfaces[SURFACE.GREEN]!;
  // Approximation that ignores the small speed-dependent term at low pace and averages it otherwise.
  return (v * v) / (2 * green.rolling * tuning.gravity * (1 + (v * green.drag) / 1.5));
}

export function simulateShot(terrain: Terrain, ctx: ShotContext, input: ShotInput, tuning: Tuning = TUNING): ShotResult {
  const club = getClub(input.clubId);
  const g = tuning.ground;
  const r = tuning.ball.radius;
  const dt = tuning.timeStep;
  const startSurface = terrain.surface(ctx.ball.x, ctx.ball.z);
  const startY = terrain.height(ctx.ball.x, ctx.ball.z);
  const aim = input.aimCdeg * CENTIDEGREE;

  const out: number[] = [];
  const events: ShotEvent[] = [];
  let t = 0;
  let px = ctx.ball.x;
  let py = startY;
  let pz = ctx.ball.z;
  let outcome: ShotOutcome = "rest";
  let carry = 0;
  let apex = 0;

  // The flagstick is in for everything but a putt, and a ball can strike it once.
  let pinStruck = club.putter;
  /** Set once the first flight's carry and apex are recorded. */
  let firstFlightDone = false;
  const pinBase = terrain.height(ctx.pin.x, ctx.pin.z);

  // Rolling state (horizontal velocity).
  let rvx = 0;
  let rvz = 0;
  let rolling = false;

  const event = (type: ShotEventType): void => {
    events.push({ type, t, x: px, y: py, z: pz });
  };
  const holeDistance = (x: number, z: number): number => {
    const dx = x - ctx.pin.x;
    const dz = z - ctx.pin.z;
    return Math.sqrt(dx * dx + dz * dz);
  };

  let landingSpin = (input.landingSpinMil ?? 0) / 1000;
  if (landingSpin > 1) landingSpin = 1;
  else if (landingSpin < -1) landingSpin = -1;

  // --- Impact -------------------------------------------------------------
  const lie = tuning.surfaces[startSurface]!;
  const lieRng = new Rng(ctx.seed, 0x11e);
  const lieSpeed = lie.lieSpeedMin + (lie.lieSpeedMax - lie.lieSpeedMin) * lieRng.next();
  event("launch");

  if (club.putter) {
    const power = input.powerMil < 0 ? 0 : input.powerMil > 1000 ? 1 : input.powerMil / 1000;
    const miss = 1 - input.strikeMil / 1000;
    // A putting stroke is short and slow, so a swing error turns the ball far less than it would a full shot.
    const heading = aim + (input.pathCdeg + tuning.impact.faceShare * input.faceCdeg) * tuning.impact.puttErrorShare * CENTIDEGREE;
    // Putting from off the green loses pace to the longer grass via rolling resistance, not here.
    const speed = g.putterMaxSpeed * power * (1 - 0.1 * miss * miss);
    rvx = speed * sin(heading);
    rvz = -speed * cos(heading);
    rolling = true;
    out.push(0, px, py, pz);
  } else {
    const bonus = ctx.carryBonus > 0 ? carryBonusFactor(club, ctx.carryBonus, tuning) : 1;
    const mods: ImpactModifiers = { speedFactor: lieSpeed * bonus, spinFactor: lie.lieSpin, mishitScale: lie.lieMishit };
    let launch = computeLaunch(input, club, { x: px, y: py + 0.02, z: pz }, tuning, mods);

    // --- Flight and bounces -------------------------------------------------
    for (let bounces = 0; ; bounces++) {
      const flight = simulateFlight(launch, ctx.env, terrain.height, tuning, aim);
      const s = flight.samples;

      // Flagstick: does this stretch of flight pass through it? Each pair of samples is a short
      // straight step; the first one that enters the stick's circle, below its top, is a strike.
      if (!pinStruck) {
        let struck = -1;
        let along = 0;
        for (let i = 0; i + 7 < s.length; i += 4) {
          const dx = s[i + 5]! - s[i + 1]!;
          const dz = s[i + 7]! - s[i + 3]!;
          const len2 = dx * dx + dz * dz;
          if (len2 <= 0) continue;
          const fx = s[i + 1]! - ctx.pin.x;
          const fz = s[i + 3]! - ctx.pin.z;
          const c = fx * fx + fz * fz - g.pinRadius * g.pinRadius;
          if (c <= 0) continue; // already beside the stick: a shot played from its foot
          const b = fx * dx + fz * dz;
          const disc = b * b - len2 * c;
          if (disc < 0) continue;
          const u = (-b - Math.sqrt(disc)) / len2;
          if (u < 0 || u > 1) continue;
          const above = s[i + 2]! + (s[i + 6]! - s[i + 2]!) * u - pinBase;
          if (above < 0 || above > g.pinHeight) continue;
          struck = i;
          along = u;
          break;
        }
        if (struck >= 0) {
          pinStruck = true;
          for (let i = out.length === 0 ? 0 : 4; i <= struck; i += 4) out.push(t + s[i]!, s[i + 1]!, s[i + 2]!, s[i + 3]!);
          const step = s[struck + 4]! - s[struck]!;
          const vx = (s[struck + 5]! - s[struck + 1]!) / step;
          const vy = (s[struck + 6]! - s[struck + 2]!) / step;
          const vz = (s[struck + 7]! - s[struck + 3]!) / step;
          px = s[struck + 1]! + (s[struck + 5]! - s[struck + 1]!) * along;
          py = s[struck + 2]! + (s[struck + 6]! - s[struck + 2]!) * along;
          pz = s[struck + 3]! + (s[struck + 7]! - s[struck + 3]!) * along;
          t += s[struck]! + step * along;
          out.push(t, px, py, pz);
          event("pin");
          if (!firstFlightDone) {
            // The carry is as far as the ball had flown when it met the stick.
            const cx = px - ctx.ball.x;
            const cz = pz - ctx.ball.z;
            carry = Math.sqrt(cx * cx + cz * cz);
            apex = flight.stats.apex;
            firstFlightDone = true;
          }
          // Off the stick: straight back at a fraction of the speed it came in with, and on past at a fraction.
          const nx = (px - ctx.pin.x) / g.pinRadius;
          const nz = (pz - ctx.pin.z) / g.pinRadius;
          const into = vx * nx + vz * nz; // negative: toward the stick
          launch = {
            position: { x: px, y: py, z: pz },
            velocity: { x: (vx - into * nx) * g.pinKeep - into * g.pinRestitution * nx, y: vy * g.pinKeep, z: (vz - into * nz) * g.pinKeep - into * g.pinRestitution * nz },
            spinAxis: launch.spinAxis,
            spinRate: launch.spinRate * 0.3,
          };
          bounces -= 1; // the strike is not a bounce: the next landing is still counted as it would have been
          continue;
        }
      }
      // The first sample of a sub-flight repeats the previous landing point; skip it after the first flight.
      for (let i = out.length === 0 ? 0 : 4; i < s.length; i += 4) out.push(t + s[i]!, s[i + 1]!, s[i + 2]!, s[i + 3]!);
      t += flight.landing.time;
      px = flight.landing.position.x;
      py = flight.landing.position.y;
      pz = flight.landing.position.z;
      if (bounces === 0 && !firstFlightDone) {
        carry = flight.stats.carry;
        apex = flight.stats.apex;
        firstFlightDone = true;
      }

      if (!flight.landed || !terrain.inBounds(px, pz)) {
        outcome = "ob";
        event("ob");
        break;
      }
      const surfaceId = terrain.surface(px, pz);
      if (surfaceId === SURFACE.WATER) {
        outcome = "water";
        event("water");
        break;
      }
      if (surfaceId === SURFACE.OB) {
        outcome = "ob";
        event("ob");
        break;
      }
      event(bounces === 0 ? "land" : "bounce");

      const vx = flight.landing.velocity.x;
      const vy = flight.landing.velocity.y;
      const vz = flight.landing.velocity.z;
      const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);

      // Slam dunk: the ball lands in the cup on the fly.
      if (surfaceId === SURFACE.GREEN && holeDistance(px, pz) < g.cupRadius && speed < 14) {
        outcome = "holed";
        px = ctx.pin.x;
        pz = ctx.pin.z;
        py = terrain.height(px, pz);
        out.push(t, px, py, pz);
        event("holed");
        break;
      }

      // Surface normal from the terrain slope.
      terrain.gradient(px, pz);
      const nl = Math.sqrt(terrain.gx * terrain.gx + 1 + terrain.gz * terrain.gz);
      const nx = -terrain.gx / nl;
      const ny = 1 / nl;
      const nz = -terrain.gz / nl;

      const surf = tuning.surfaces[surfaceId]!;
      const vn = vx * nx + vy * ny + vz * nz; // negative: into the ground
      let tx = vx - vn * nx;
      let ty = vy - vn * ny;
      let tz = vz - vn * nz;
      const tSpeed = Math.sqrt(tx * tx + ty * ty + tz * tz);

      // The turf takes more of the forward speed the steeper the ball comes in...
      const steep = speed > 0 ? -vn / speed : 0;
      let keep = 1 - surf.grab * steep;
      let backSurface = 0; // backspin still on the ball at landing, as surface speed
      // ...and backspin checks it further (topspin releases it slightly).
      if (tSpeed > 0.01) {
        const sx = launch.spinAxis.x * flight.landing.spinRate;
        const sy = launch.spinAxis.y * flight.landing.spinRate;
        const sz = launch.spinAxis.z * flight.landing.spinRate;
        // Backspin component: spin · (tangent × normal).
        const cx = (ty * nz - tz * ny) / tSpeed;
        const cy = (tz * nx - tx * nz) / tSpeed;
        const cz = (tx * ny - ty * nx) / tSpeed;
        const back = (sx * cx + sy * cy + sz * cz) * r;
        if (back > 0) backSurface = back;
        // Backspin checks the ball; topspin (including the roll it picks up after a first bounce) releases it a little.
        let spinKeep = back >= 0 ? 1 / (1 + (surf.check * back) / (tSpeed + 1)) : 1 + (0.15 * -back) / (tSpeed + 1);
        if (spinKeep > 1.15) spinKeep = 1.15;
        if (spinKeep < 0.05) spinKeep = 0.05;
        keep *= spinKeep;
      }
      if (keep < 0) keep = 0;
      // Spin the player added in the air acts once, at the first landing.
      if (bounces === 0 && landingSpin !== 0) {
        if (landingSpin < 0) keep *= 1 + g.landingRoll * -landingSpin;
        else {
          let grip = backSurface / g.landingSpinRef;
          if (grip > 1) grip = 1;
          keep *= 1 - g.landingSpinBack * landingSpin * grip; // may go negative: the ball spins back
        }
      }
      tx *= keep;
      ty *= keep;
      tz *= keep;

      const rebound = (-vn * surf.restitution) / (1 + -vn / g.softness);

      if (rebound < g.minBounceSpeed || bounces >= g.maxBounces) {
        rvx = tx;
        rvz = tz;
        rolling = true;
        break;
      }

      // After the bounce the ball's spin matches rolling at its new forward speed.
      const newT = Math.sqrt(tx * tx + ty * ty + tz * tz);
      let ax = 1;
      let ay = 0;
      let az = 0;
      if (newT > 0.01) {
        // rolling axis = normal × direction of travel
        ax = (ny * tz - nz * ty) / newT;
        ay = (nz * tx - nx * tz) / newT;
        az = (nx * ty - ny * tx) / newT;
      }
      launch = {
        position: { x: px, y: py + 0.002, z: pz },
        velocity: { x: tx + rebound * nx, y: ty + rebound * ny, z: tz + rebound * nz },
        spinAxis: { x: ax, y: ay, z: az },
        spinRate: newT / r,
      };
    }
  }

  // --- Roll ---------------------------------------------------------------
  if (rolling) {
    event("roll");
    const gravity = tuning.gravity;
    const maxSteps = Math.floor(g.maxRollTime / dt);
    let step = 0;
    for (; step < maxSteps; step++) {
      const surfaceId = terrain.surface(px, pz);
      if (surfaceId === SURFACE.WATER) {
        outcome = "water";
        event("water");
        break;
      }
      if (surfaceId === SURFACE.OB) {
        outcome = "ob";
        event("ob");
        break;
      }
      const surf = tuning.surfaces[surfaceId]!;
      const speed = Math.sqrt(rvx * rvx + rvz * rvz);
      terrain.gradient(px, pz);
      // A rolling sphere accelerates down a slope at 5/7 g sin(theta).
      const sax = (-5 / 7) * gravity * terrain.gx;
      const saz = (-5 / 7) * gravity * terrain.gz;
      const staticFriction = surf.rolling * gravity;
      const friction = staticFriction * (1 + speed * surf.drag);
      const slopeAccel = Math.sqrt(sax * sax + saz * saz);
      if (speed < g.stopSpeed && slopeAccel <= staticFriction) break;

      let nvx = rvx + sax * dt;
      let nvz = rvz + saz * dt;
      const nSpeed = Math.sqrt(nvx * nvx + nvz * nvz);
      const drop = friction * dt;
      if (nSpeed <= drop) {
        nvx = 0;
        nvz = 0;
      } else {
        const scale = (nSpeed - drop) / nSpeed;
        nvx *= scale;
        nvz *= scale;
      }
      const qx = px + nvx * dt;
      const qz = pz + nvz * dt;

      // Cup: does this step pass close enough to the hole, slowly enough?
      if (surfaceId === SURFACE.GREEN) {
        const sx = qx - px;
        const sz = qz - pz;
        const len2 = sx * sx + sz * sz;
        let f = len2 > 0 ? ((ctx.pin.x - px) * sx + (ctx.pin.z - pz) * sz) / len2 : 0;
        if (f < 0) f = 0;
        else if (f > 1) f = 1;
        const miss = holeDistance(px + sx * f, pz + sz * f);
        if (miss < g.cupRadius && nSpeed < g.cupMaxSpeed * (1 - 0.55 * (miss / g.cupRadius))) {
          t += dt;
          px = ctx.pin.x;
          pz = ctx.pin.z;
          py = terrain.height(px, pz);
          out.push(t, px, py, pz);
          outcome = "holed";
          event("holed");
          break;
        }
      }

      // Flagstick: a ball rolling into it is knocked back off it, and usually drops on the next step.
      if (!pinStruck) {
        const sx = qx - px;
        const sz = qz - pz;
        const len2 = sx * sx + sz * sz;
        let f = len2 > 0 ? ((ctx.pin.x - px) * sx + (ctx.pin.z - pz) * sz) / len2 : 0;
        if (f < 0) f = 0;
        else if (f > 1) f = 1;
        const cx = px + sx * f;
        const cz = pz + sz * f;
        const miss = holeDistance(cx, cz);
        if (miss < g.pinRadius && nSpeed > 0) {
          pinStruck = true;
          // Out from the stick toward where the ball is; dead centre, straight back the way it came.
          const nx = miss > 1e-6 ? (cx - ctx.pin.x) / miss : -nvx / nSpeed;
          const nz = miss > 1e-6 ? (cz - ctx.pin.z) / miss : -nvz / nSpeed;
          const into = nvx * nx + nvz * nz;
          const back = into < 0 ? -into * g.pinRestitution : into;
          nvx = (nvx - into * nx) * g.pinKeep + back * nx;
          nvz = (nvz - into * nz) * g.pinKeep + back * nz;
          px = ctx.pin.x + nx * g.pinRadius;
          pz = ctx.pin.z + nz * g.pinRadius;
          py = terrain.height(px, pz);
          rvx = nvx;
          rvz = nvz;
          t += dt;
          out.push(t, px, py, pz);
          event("pin");
          continue;
        }
      }

      px = qx;
      pz = qz;
      py = terrain.height(px, pz);
      rvx = nvx;
      rvz = nvz;
      t += dt;
      if ((step + 1) % tuning.sampleEvery === 0) out.push(t, px, py, pz);
    }
    if (outcome === "rest") {
      py = terrain.height(px, pz);
      out.push(t, px, py, pz);
    }
  }

  if (outcome === "rest") event("rest");

  const dx = px - ctx.ball.x;
  const dz = pz - ctx.ball.z;
  return {
    samples: Float64Array.from(out),
    events,
    outcome,
    final: { x: px, y: py, z: pz, surface: terrain.surface(px, pz) },
    startSurface,
    stats: {
      carry,
      total: Math.sqrt(dx * dx + dz * dz),
      apex,
      offline: dx * cos(aim) + dz * sin(aim),
      toPin: outcome === "holed" ? 0 : holeDistance(px, pz),
      duration: t,
    },
    engineVersion: ENGINE_VERSION,
  };
}
