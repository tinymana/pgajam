/**
 * Fits the aerodynamic coefficients so that a stock shot with every club
 * reproduces the real-world carry, peak height and landing angle published
 * for it. Run with:  pnpm calibrate
 *
 * This is a development tool, not engine code, so it may use Math freely.
 * Paste the printed coefficients into packages/engine/src/tuning.ts, then
 * run `pnpm golden:update` because the physics has changed.
 */
import { CLUBS as ALL_CLUBS } from "../packages/engine/src/clubs";
import { simulateFlight } from "../packages/engine/src/flight";
import { computeLaunch } from "../packages/engine/src/impact";
import { TUNING, type AeroTuning, type Tuning } from "../packages/engine/src/tuning";
import { STANDARD_ENVIRONMENT, type ShotInput } from "../packages/engine/src/types";

const CLUBS = ALL_CLUBS.filter((c) => !c.estimated && !c.putter);
const flat = (): number => 0;
const KEYS = ["cd0", "cd1", "cdLowSpeed", "cdSpeedRef", "clRoot", "clLinear", "clMax", "spinDecayTime"] as const;
const SCALE = [0.05, 0.1, 0.1, 10, 0.1, 0.2, 0.05, 5];

function stock(clubId: string): ShotInput {
  return { clubId, aimCdeg: 0, powerMil: 1000, pathCdeg: 0, faceCdeg: 0, strikeMil: 1000, shotType: "full" };
}

function toAero(v: number[]): AeroTuning {
  return { cd0: v[0]!, cd1: v[1]!, cdLowSpeed: v[2]!, cdSpeedRef: v[3]!, clRoot: v[4]!, clLinear: v[5]!, clMax: v[6]!, spinDecayTime: v[7]! };
}

function evaluate(aero: AeroTuning) {
  const tuning: Tuning = { ...TUNING, aero };
  return CLUBS.map((club) => {
    const launch = computeLaunch(stock(club.id), club, { x: 0, y: 0, z: 0 }, tuning);
    const { stats } = simulateFlight(launch, STANDARD_ENVIRONMENT, flat, tuning);
    return { club, stats };
  });
}

function cost(v: number[]): number {
  // Keep the fit inside physically sensible ranges for a dimpled ball.
  if (v[0]! < 0.15 || v[1]! < 0 || v[2]! < 0 || v[3]! < 30 || v[3]! > 90 || v[4]! < 0 || v[6]! < 0.15 || v[6]! > 0.6 || v[7]! < 15 || v[7]! > 50)
    return 1e9;
  let total = 0;
  for (const { club, stats } of evaluate(toAero(v))) {
    const carry = (stats.carry - club.reference.carry) / club.reference.carry;
    const apex = (stats.apex - club.reference.apex) / club.reference.apex;
    const land = (stats.landAngle - club.reference.landAngle) / club.reference.landAngle;
    // Carry matters most to how the game plays, so it carries nine times the weight.
    total += 9 * carry * carry + apex * apex + land * land;
  }
  return total;
}

/** Nelder–Mead simplex minimiser. */
function minimise(start: number[], iterations: number): number[] {
  const n = start.length;
  let simplex = [start, ...start.map((_, i) => start.map((x, j) => (i === j ? x + SCALE[j]! : x)))];
  let costs = simplex.map(cost);
  for (let it = 0; it < iterations; it++) {
    const order = costs.map((c, i) => [c, i] as const).sort((a, b) => a[0] - b[0]);
    simplex = order.map(([, i]) => simplex[i]!);
    costs = order.map(([c]) => c);
    const centroid = Array.from({ length: n }, (_, j) => simplex.slice(0, n).reduce((s, p) => s + p[j]!, 0) / n);
    const worst = simplex[n]!;
    const along = (t: number): number[] => centroid.map((c, j) => c + t * (worst[j]! - c));
    const reflected = along(-1);
    const cr = cost(reflected);
    if (cr < costs[0]!) {
      const expanded = along(-2);
      const ce = cost(expanded);
      [simplex[n], costs[n]] = ce < cr ? [expanded, ce] : [reflected, cr];
    } else if (cr < costs[n - 1]!) {
      [simplex[n], costs[n]] = [reflected, cr];
    } else {
      const contracted = along(0.5);
      const cc = cost(contracted);
      if (cc < costs[n]!) {
        [simplex[n], costs[n]] = [contracted, cc];
      } else {
        const best = simplex[0]!;
        simplex = simplex.map((p) => p.map((x, j) => best[j]! + 0.5 * (x - best[j]!)));
        costs = simplex.map(cost);
      }
    }
  }
  const bestIndex = costs.indexOf(Math.min(...costs));
  return simplex[bestIndex]!;
}

// Multi-start: Nelder–Mead finds local minima, so try several physically plausible starting points.
const RANGES: [number, number][] = [
  [0.15, 0.28], [0, 0.5], [0, 0.3], [40, 80], [0.2, 0.7], [-0.5, 0.5], [0.25, 0.5], [15, 40],
];
let state = 12345;
const rand = (): number => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0), state / 4294967296);
let best = KEYS.map((key) => TUNING.aero[key]);
let bestCost = cost(best);
for (let start = 0; start < 14; start++) {
  let candidate = start === 0 ? best : RANGES.map(([lo, hi]) => lo + (hi - lo) * rand());
  for (let restart = 0; restart < 3; restart++) candidate = minimise(candidate, 250);
  const c = cost(candidate);
  if (c < bestCost) [best, bestCost] = [candidate, c];
}

const aero = toAero(best.map((x) => Math.round(x * 1e4) / 1e4));
console.log("Fitted aero coefficients:\n", JSON.stringify(aero), "\ncost", cost(KEYS.map((key) => aero[key])).toFixed(5), "\n");
console.log("club              carry (ref)   err%    apex (ref)   land° (ref)");
for (const { club, stats } of evaluate(aero)) {
  const deg = (r: number): string => ((r * 180) / Math.PI).toFixed(1);
  const err = ((stats.carry / club.reference.carry - 1) * 100).toFixed(1);
  console.log(
    `${club.name.padEnd(16)} ${stats.carry.toFixed(1).padStart(6)} (${club.reference.carry})  ${err.padStart(5)}   ` +
      `${stats.apex.toFixed(1).padStart(5)} (${club.reference.apex})   ${deg(stats.landAngle).padStart(5)} (${deg(club.reference.landAngle)})`,
  );
}
