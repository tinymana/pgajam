import { describe, expect, it } from "vitest";
import { SURFACE } from "../src/course";
import { demoCourse } from "../src/courses/demo";
import { plantFor, plantsOf } from "../src/plants";
import { simulateShot, type ShotContext, type ShotInput } from "../src/index";
import { TUNING } from "../src/tuning";

describe("trees", () => {
  const terrain = demoCourse();
  const course = terrain.course;
  const env = { airDensity: 1.2, windX: 0, windZ: 0 };
  const open = { ...TUNING, ground: { ...TUNING.ground, treesBlock: false } };
  // A mid-iron played straight at each tall tree from 45 m south of it, where that spot is playable.
  const input: ShotInput = { clubId: "7i", aimCdeg: 0, powerMil: 1000, pathCdeg: 0, faceCdeg: 0, strikeMil: 1000, shotType: "full" };
  const cases = course.trees
    .map((tree, i) => ({ tree, plant: plantFor(course.biome, tree, i) }))
    .filter(({ plant }) => plant.top > 8 && plant.base > 0)
    .map(({ tree, plant }) => ({ plant, ball: { x: tree.x, z: tree.z + 45 } }))
    .filter(({ ball }) => terrain.inBounds(ball.x, ball.z) && terrain.surface(ball.x, ball.z) !== SURFACE.WATER && terrain.surface(ball.x, ball.z) !== SURFACE.OB);
  const played = cases.map(({ plant, ball }) => {
    const ctx: ShotContext = { ball, pin: course.holes[0]!.pin, env, carryBonus: 0, seed: 3 };
    return { plant, ball, ctx, result: simulateShot(terrain, ctx, input), free: simulateShot(terrain, ctx, input, open) };
  });
  const stopped = played.filter(({ result }) => result.events.some((e) => e.type === "tree" || e.type === "trunk"));

  it("the demo course has tall trees to play at", () => {
    expect(cases.length).toBeGreaterThan(3);
  });

  it("a ball played straight at a tall tree hits it, most of the time", () => {
    expect(stopped.length / played.length).toBeGreaterThan(0.6);
  });

  it("a tree that is hit keeps the ball: it finishes far short of where it would have flown", () => {
    for (const { ball, result, free } of stopped) {
      const withTree = Math.hypot(result.final.x - ball.x, result.final.z - ball.z);
      const without = Math.hypot(free.final.x - ball.x, free.final.z - ball.z);
      expect(withTree).toBeLessThan(without);
    }
  });

  it("each strike is inside a plant, and a shot is not caught again and again", () => {
    const plants = course.trees.map((tree, i) => plantFor(course.biome, tree, i));
    for (const { result } of stopped) {
      const strikes = result.events.filter((e) => e.type === "tree" || e.type === "trunk");
      const hit = strikes.map((e) => plants.findIndex((plant) => Math.hypot(e.x - plant.x, e.z - plant.z) <= Math.max(plant.radius, plant.trunk) + 1e-6));
      for (const index of hit) expect(index).toBeGreaterThanOrEqual(0);
      // Plants overlap, so a ball can meet several in a row, but each only once: never more strikes than plants nearby.
      expect(strikes.length).toBeLessThanOrEqual(6);
    }
  });

  it("time runs forward through a strike and the answer is the same every time", () => {
    for (const { ctx, result } of stopped) {
      for (let i = 4; i < result.samples.length; i += 4) expect(result.samples[i]!).toBeGreaterThanOrEqual(result.samples[i - 4]!);
      expect(Array.from(simulateShot(terrain, ctx, input).samples)).toEqual(Array.from(result.samples));
    }
  });

  it("with trees switched off in the tuning, nothing is hit", () => {
    for (const { free } of played) expect(free.events.some((e) => e.type === "tree" || e.type === "trunk")).toBe(false);
  });

  it("every biome's plants are sane: a crown inside its height, shrubs with no trunk", () => {
    for (const biome of ["parkland", "links", "desert", "somewhere-new"]) {
      for (const kind of plantsOf(biome)) {
        expect(kind.height).toBeGreaterThan(0);
        expect(kind.clear).toBeGreaterThanOrEqual(0);
        expect(kind.clear).toBeLessThan(1);
        expect(kind.density).toBeGreaterThan(0);
        expect(kind.density).toBeLessThanOrEqual(1);
        if (kind.clear === 0) expect(kind.trunk).toBe(0);
      }
    }
  });
});
