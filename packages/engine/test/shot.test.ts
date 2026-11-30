import { describe, expect, it } from "vitest";
import { planShot } from "../src/bot";
import { CLUBS } from "../src/clubs";
import { SURFACE, Terrain } from "../src/course";
import { buildCourse, buildFlatCourse } from "../src/courseBuilder";
import { demoCourse } from "../src/courses/demo";
import { isIceCold, momentumAfterHole, momentumAfterShot, momentumCarryBonus, momentumLevel, momentumSweetScale, NO_MOMENTUM } from "../src/momentum";
import { Rng } from "../src/rng";
import { applyShot, scoreName, startHole, strokeLimit } from "../src/round";
import { fullCarry, simulateShot, type ShotContext } from "../src/shot";
import { STANDARD_ENVIRONMENT, type ShotInput } from "../src/types";
import { YARD } from "../src/units";

const fairway = buildFlatCourse(SURFACE.FAIRWAY);
const green = buildFlatCourse(SURFACE.GREEN);
const rough = buildFlatCourse(SURFACE.ROUGH);
const sand = buildFlatCourse(SURFACE.SAND);

function ctx(overrides: Partial<ShotContext> = {}): ShotContext {
  return { ball: { x: 0, z: 0 }, pin: { x: 150, z: 150 }, env: STANDARD_ENVIRONMENT, carryBonus: 0, seed: 7, ...overrides };
}
function full(clubId: string, overrides: Partial<ShotInput> = {}): ShotInput {
  return { clubId, aimCdeg: 0, powerMil: 1000, pathCdeg: 0, faceCdeg: 0, strikeMil: 1000, shotType: "full", ...overrides };
}
function putt(powerMil: number, overrides: Partial<ShotInput> = {}): ShotInput {
  return { clubId: "pt", aimCdeg: 0, powerMil, pathCdeg: 0, faceCdeg: 0, strikeMil: 1000, shotType: "putt", ...overrides };
}

describe("bounce and roll", () => {
  it("a drive runs out 12–30 yards on a flat fairway", () => {
    const { stats, outcome } = simulateShot(fairway, ctx(), full("1w"));
    expect(outcome).toBe("rest");
    const roll = (stats.total - stats.carry) / YARD;
    expect(roll).toBeGreaterThan(12);
    expect(roll).toBeLessThan(30);
  });

  it("on a green, short irons stop within a few yards and run-out shrinks club by club", () => {
    let previous = Infinity;
    for (const club of CLUBS.filter((c) => !c.putter)) {
      const stats = simulateShot(green, ctx(), full(club.id)).stats;
      const roll = (stats.total - stats.carry) / YARD;
      expect(roll, club.name).toBeGreaterThanOrEqual(0);
      expect(roll, club.name).toBeLessThanOrEqual(previous);
      previous = roll;
    }
    for (const id of ["7i", "8i", "9i", "pw", "gw", "sw", "lw"]) {
      const stats = simulateShot(green, ctx(), full(id)).stats;
      expect((stats.total - stats.carry) / YARD, id).toBeLessThan(10);
    }
  });

  it("run-out changes smoothly with spin: no sudden jumps between neighbouring strikes", () => {
    for (const id of ["5i", "7i", "9i", "pw", "sw"]) {
      let previous: number | undefined;
      for (let bias = -1000; bias <= 1000; bias += 100) {
        const stats = simulateShot(green, ctx(), full(id, { spinBiasMil: bias })).stats;
        const roll = stats.total - stats.carry;
        if (previous !== undefined) {
          expect(roll, `${id} at ${bias}`).toBeLessThanOrEqual(previous + 0.01); // more backspin never rolls further
          expect(previous - roll, `${id} at ${bias}`).toBeLessThan(previous * 0.5 + 1); // and never falls off a cliff
        }
        previous = roll;
      }
    }
  });

  it("rough and sand kill the ball faster than fairway", () => {
    const onFairway = simulateShot(fairway, ctx(), full("5i")).stats;
    const inRough = simulateShot(rough, ctx({ seed: 1 }), full("5i"));
    const inSand = simulateShot(sand, ctx({ seed: 1 }), full("5i"));
    // Hitting out of a bad lie also costs carry.
    expect(inRough.stats.carry).toBeLessThan(onFairway.carry);
    expect(inSand.stats.carry).toBeLessThan(onFairway.carry);
    expect(inSand.stats.total - inSand.stats.carry).toBeLessThan(2);
  });

  it("a bad lie's randomness is bounded and reproducible from the seed", () => {
    const a = simulateShot(rough, ctx({ seed: 99 }), full("7i"));
    const b = simulateShot(rough, ctx({ seed: 99 }), full("7i"));
    expect(Array.from(a.samples)).toEqual(Array.from(b.samples));
    const clean = simulateShot(fairway, ctx(), full("7i")).stats.carry;
    for (let seed = 0; seed < 40; seed++) {
      const carry = simulateShot(rough, ctx({ seed }), full("7i")).stats.carry;
      expect(carry).toBeLessThan(clean);
      expect(carry).toBeGreaterThan(clean * 0.6);
    }
  });

  it("lie relief (the Recovery skill) takes back part of a bad lie's loss, and none from a good lie", () => {
    const clean = simulateShot(fairway, ctx(), full("7i")).stats.carry;
    for (const [terrain, seed] of [[rough, 3], [sand, 11]] as const) {
      const none = simulateShot(terrain, ctx({ seed }), full("7i")).stats.carry;
      const zero = simulateShot(terrain, ctx({ seed, lieReliefMil: 0 }), full("7i")).stats.carry;
      const some = simulateShot(terrain, ctx({ seed, lieReliefMil: 400 }), full("7i")).stats.carry;
      expect(zero).toBe(none);
      expect(some).toBeGreaterThan(none);
      expect(some).toBeLessThan(clean);
    }
    expect(simulateShot(fairway, ctx({ lieReliefMil: 400 }), full("7i")).stats.carry).toBe(clean);
  });

  it("every shot comes to rest in finite time with finite numbers", () => {
    const terrain = demoCourse();
    const rng = Rng.fromString("rest");
    const clubs = CLUBS.map((c) => c.id);
    for (let i = 0; i < 250; i++) {
      const hole = terrain.course.holes[i % 3]!;
      const clubId = clubs[rng.int(0, clubs.length - 1)]!;
      const input: ShotInput = {
        clubId,
        aimCdeg: rng.int(0, 35999),
        powerMil: rng.int(50, 1000),
        pathCdeg: rng.int(-900, 900),
        faceCdeg: rng.int(-900, 900),
        strikeMil: rng.int(300, 1000),
        shotType: clubId === "pt" ? "putt" : "full",
      };
      const start = i % 2 === 0 ? hole.tee : hole.greenCenter;
      const result = simulateShot(terrain, { ball: start, pin: hole.pin, env: { airDensity: 1.2, windX: 4, windZ: -3 }, carryBonus: 0, seed: i }, input);
      expect(result.stats.duration).toBeLessThan(90);
      for (const v of result.samples) expect(Number.isFinite(v)).toBe(true);
      expect(["rest", "holed", "water", "ob"]).toContain(result.outcome);
    }
  });
});

describe("spin bias (ball impact point)", () => {
  it("striking low adds backspin: higher flight, less run; striking high does the opposite", () => {
    const neutral = simulateShot(green, ctx(), full("7i")).stats;
    const bite = simulateShot(green, ctx(), full("7i", { spinBiasMil: 1000 })).stats;
    const run = simulateShot(green, ctx(), full("7i", { spinBiasMil: -1000 })).stats;
    expect(bite.apex).toBeGreaterThan(neutral.apex);
    expect(run.apex).toBeLessThan(neutral.apex);
    expect(bite.total - bite.carry).toBeLessThan(neutral.total - neutral.carry);
    expect(run.total - run.carry).toBeGreaterThan(neutral.total - neutral.carry);
  });

  it("an absent bias is identical to zero", () => {
    const a = simulateShot(fairway, ctx(), full("5i"));
    const b = simulateShot(fairway, ctx(), full("5i", { spinBiasMil: 0 }));
    expect(Array.from(a.samples)).toEqual(Array.from(b.samples));
  });
});

describe("in-air spin (applied at the first landing)", () => {
  const firstLanding = (r: ReturnType<typeof simulateShot>): number => r.events.find((e) => e.type === "land")!.t;

  it("does not change the flight at all, only what happens after landing", () => {
    const plain = simulateShot(green, ctx(), full("pw"));
    for (const landingSpinMil of [-1000, 1000]) {
      const spun = simulateShot(green, ctx(), full("pw", { landingSpinMil }));
      const land = firstLanding(plain);
      expect(firstLanding(spun)).toBe(land);
      expect(spun.stats.carry).toBe(plain.stats.carry);
      for (let i = 0; i < plain.samples.length && plain.samples[i]! <= land; i += 4) {
        expect(spun.samples[i + 1]).toBe(plain.samples[i + 1]);
        expect(spun.samples[i + 2]).toBe(plain.samples[i + 2]);
        expect(spun.samples[i + 3]).toBe(plain.samples[i + 3]);
      }
    }
  });

  it("a wedge spins back off a green; roll makes it release", () => {
    const plain = simulateShot(green, ctx(), full("pw")).stats;
    const back = simulateShot(green, ctx(), full("pw", { landingSpinMil: 1000 })).stats;
    const roll = simulateShot(green, ctx(), full("pw", { landingSpinMil: -1000 })).stats;
    expect(back.total).toBeLessThan(back.carry - 0.5); // finishes behind where it landed
    expect(roll.total - roll.carry).toBeGreaterThan((plain.total - plain.carry) * 1.4);
  });

  it("more taps, more effect, in order", () => {
    let previous = Infinity;
    for (const landingSpinMil of [-1000, -667, -333, 0, 333, 667, 1000]) {
      const total = simulateShot(green, ctx(), full("9i", { landingSpinMil })).stats.total;
      expect(total).toBeLessThan(previous);
      previous = total;
    }
  });

  it("a driver has too little backspin to come back: it just stops sooner", () => {
    const plain = simulateShot(fairway, ctx(), full("1w")).stats;
    const back = simulateShot(fairway, ctx(), full("1w", { landingSpinMil: 1000 })).stats;
    expect(back.total).toBeGreaterThan(back.carry);
    expect(back.total).toBeLessThan(plain.total);
  });
});

describe("putting", () => {
  it("green speed: a ball rolled at Stimpmeter speed travels about 9–10 feet", () => {
    const { stats } = simulateShot(green, ctx(), putt(Math.round((1.83 / 7) * 1000)));
    expect(stats.total / 0.3048).toBeGreaterThan(8.5);
    expect(stats.total / 0.3048).toBeLessThan(10.5);
  });

  it("harder putts roll further", () => {
    let last = 0;
    for (let p = 50; p <= 1000; p += 50) {
      const d = simulateShot(green, ctx(), putt(p)).stats.total;
      expect(d).toBeGreaterThan(last);
      last = d;
    }
  });

  it("a putt breaks downhill on a tilted green", () => {
    // Green tilted so that +x is downhill.
    const tilted = new Terrain(
      buildCourse({
        id: "tilt",
        name: "Tilt",
        seed: "tilt",
        originX: -100,
        originZ: -100,
        width: 200,
        depth: 200,
        reliefBroad: 0,
        reliefFine: 0,
        ponds: [],
        treeCount: 0,
        holes: [
          {
            par: 3,
            path: [
              { x: 0, z: 80 },
              { x: 0, z: 0 },
            ],
            fairwayWidth: 20,
            fairwayStart: 20,
            green: { rx: 30, rz: 30, slopeX: -0.03, slopeZ: 0, pinDX: 0, pinDZ: -10 },
            bunkers: [],
          },
        ],
      }),
    );
    const result = simulateShot(tilted, ctx({ ball: { x: 0, z: 10 }, pin: { x: 0, z: -10 } }), putt(420));
    expect(result.final.x).toBeGreaterThan(0.5); // drifted downhill
    expect(result.final.z).toBeLessThan(5); // and travelled up the line
  });

  it("holes a straight putt at sensible pace, and lips out when hit far too hard", () => {
    const pin = { x: 0, z: -4 };
    const good = simulateShot(green, ctx({ pin }), putt(330));
    expect(good.outcome).toBe("holed");
    expect(good.final.x).toBe(pin.x);
    expect(good.final.z).toBe(pin.z);
    const tooHard = simulateShot(green, ctx({ pin }), putt(950));
    expect(tooHard.outcome).toBe("rest");
    const wide = simulateShot(green, ctx({ pin }), putt(330, { aimCdeg: 300 }));
    expect(wide.outcome).toBe("rest");
  });
});

describe("hazards and rules", () => {
  const terrain = demoCourse();
  const hole2 = terrain.course.holes[1]!;

  it("the demo course has three holes with tees on tee boxes and pins on greens", () => {
    expect(terrain.course.holes.map((h) => h.par)).toEqual([4, 3, 5]);
    for (const hole of terrain.course.holes) {
      expect(terrain.surface(hole.tee.x, hole.tee.z)).toBe(SURFACE.TEE);
      expect(terrain.surface(hole.pin.x, hole.pin.z)).toBe(SURFACE.GREEN);
    }
    const yards = terrain.course.holes.map((h) => Math.round(h.length / YARD));
    expect(yards[0]).toBeGreaterThan(340);
    expect(yards[1]).toBeGreaterThan(140);
    expect(yards[1]).toBeLessThan(190);
    expect(yards[2]).toBeGreaterThan(480);
  });

  it("a ball that comes up short on the par 3 finds the water and costs a stroke", () => {
    const input = full("pw", { aimCdeg: 7059, powerMil: 760 });
    const result = simulateShot(terrain, { ball: hole2.tee, pin: hole2.pin, env: STANDARD_ENVIRONMENT, carryBonus: 0, seed: 1 }, input);
    expect(result.outcome).toBe("water");
    const after = applyShot(startHole(hole2), result);
    expect(after.strokes).toBe(2);
    expect(after.penalties).toBe(1);
    expect(after.ball).toEqual(hole2.tee); // replay from the same spot
  });

  it("a ball hit off the property is out of bounds", () => {
    const hole1 = terrain.course.holes[0]!;
    const result = simulateShot(terrain, { ball: hole1.tee, pin: hole1.pin, env: STANDARD_ENVIRONMENT, carryBonus: 0, seed: 1 }, full("1w", { aimCdeg: 27000 }));
    expect(result.outcome).toBe("ob");
    expect(applyShot(startHole(hole1), result).penalties).toBe(1);
  });

  it("the stroke limit ends a hole", () => {
    const hole1 = terrain.course.holes[0]!;
    let state = startHole(hole1);
    const dribble = putt(30, { aimCdeg: 9000 });
    for (let i = 0; i < 20 && !state.complete; i++) {
      state = applyShot(state, simulateShot(terrain, { ball: state.ball, pin: hole1.pin, env: STANDARD_ENVIRONMENT, carryBonus: 0, seed: i }, dribble));
    }
    expect(state.complete).toBe(true);
    expect(state.pickedUp).toBe(true);
    expect(state.strokes).toBe(strokeLimit(hole1.par));
  });

  it("score names", () => {
    expect(scoreName(1, 3)).toBe("HOLE IN ONE");
    expect(scoreName(2, 5)).toBe("ALBATROSS");
    expect(scoreName(3, 5)).toBe("EAGLE");
    expect(scoreName(3, 4)).toBe("BIRDIE");
    expect(scoreName(4, 4)).toBe("PAR");
    expect(scoreName(5, 4)).toBe("BOGEY");
  });

  it("the bot can finish every hole in a sensible score, in calm and in wind", () => {
    for (const env of [STANDARD_ENVIRONMENT, { airDensity: 1.225, windX: 5, windZ: 3 }]) {
      for (const hole of terrain.course.holes) {
        let state = startHole(hole);
        for (let n = 0; n < 14 && !state.complete; n++) {
          const input = planShot(terrain, hole, state.ball, env, n + 1);
          state = applyShot(state, simulateShot(terrain, { ball: state.ball, pin: hole.pin, env, carryBonus: 0, seed: n + 1 }, input));
        }
        expect(state.pickedUp, `hole ${hole.index + 1}`).toBe(false);
        expect(state.strokes, `hole ${hole.index + 1}`).toBeLessThanOrEqual(hole.par + 1);
      }
    }
  });
});

describe("momentum", () => {
  it("two perfect swings heat up, three catch fire, and the first miss puts it out", () => {
    let m = momentumAfterShot(NO_MOMENTUM, true);
    expect(momentumLevel(m)).toBe("none");
    m = momentumAfterShot(m, true);
    expect(momentumLevel(m)).toBe("heating");
    m = momentumAfterShot(m, true);
    expect(momentumLevel(m)).toBe("fire");
    expect(momentumCarryBonus(m)).toBeCloseTo(5 * YARD, 12);
    expect(momentumSweetScale(m)).toBeGreaterThan(1);
    for (let i = 0; i < 5; i++) m = momentumAfterShot(m, true);
    expect(momentumLevel(m)).toBe("fire");
    m = momentumAfterShot(m, false);
    expect(momentumLevel(m)).toBe("none");
    expect(momentumCarryBonus(m)).toBe(0);
    expect(momentumSweetScale(m)).toBe(1);
  });

  it("a miss breaks the streak, and a birdie-lit fire also ends on a miss", () => {
    let m = momentumAfterShot(momentumAfterShot(NO_MOMENTUM, true), false);
    expect(m.perfectStreak).toBe(0);
    m = momentumAfterShot(momentumAfterHole(NO_MOMENTUM, -2), false);
    expect(momentumLevel(m)).not.toBe("fire");
  });

  it("a birdie heats up; two in a row or an eagle catch fire", () => {
    let m = momentumAfterHole(NO_MOMENTUM, -1);
    expect(momentumLevel(m)).toBe("heating");
    m = momentumAfterHole(m, -1);
    expect(momentumLevel(m)).toBe("fire");
    expect(momentumLevel(momentumAfterHole(NO_MOMENTUM, -2))).toBe("fire");
    expect(momentumLevel(momentumAfterHole(NO_MOMENTUM, 0))).toBe("none");
  });

  it("a bogey resets heat and fire; a par keeps them", () => {
    let m = momentumAfterShot(momentumAfterShot(NO_MOMENTUM, true), true);
    expect(momentumLevel(momentumAfterHole(m, 0))).toBe("heating");
    expect(momentumLevel(momentumAfterHole(m, 1))).toBe("none");
    m = momentumAfterShot(m, true);
    expect(momentumLevel(momentumAfterHole(m, 0))).toBe("fire");
    expect(momentumLevel(momentumAfterHole(m, 2))).toBe("none");
  });

  it("two bogeys in a row go ice cold", () => {
    let m = momentumAfterHole(NO_MOMENTUM, 1);
    expect(isIceCold(m)).toBe(false);
    m = momentumAfterHole(m, 2);
    expect(isIceCold(m)).toBe(true);
    expect(isIceCold(momentumAfterHole(m, 0))).toBe(false);
  });

  it("the On Fire bonus adds about five yards to a full shot and nothing else changes", () => {
    for (const id of ["1w", "7i", "pw"]) {
      const base = simulateShot(fairway, ctx(), full(id)).stats;
      const boosted = simulateShot(fairway, ctx({ carryBonus: 5 * YARD }), full(id)).stats;
      const gain = (boosted.carry - base.carry) / YARD;
      expect(gain, id).toBeGreaterThan(3.5);
      expect(gain, id).toBeLessThan(6.5);
      expect(boosted.offline).toBeCloseTo(base.offline, 9);
    }
    expect(fullCarry(CLUBS[0]!)).toBeGreaterThan(200);
  });
});
