import { describe, expect, it } from "vitest";
import { EMPTY_CAREER, formatIndex, handicapIndex, roundDifferential, type CareerStats } from "./career";

const withRounds = (differentials: number[]): CareerStats => ({ ...EMPTY_CAREER, holeScores: [], differentials });

describe("handicap index", () => {
  it("scales a short round up to eighteen holes and eases it on a harder course", () => {
    expect(roundDifferential(1, 3, 3)).toBe(6);
    expect(roundDifferential(2, 9, 3)).toBe(4);
    expect(roundDifferential(2, 9, 5)).toBe(1);
    expect(roundDifferential(2, 9, 1)).toBe(7);
  });

  it("is not given until three rounds are in", () => {
    expect(handicapIndex(withRounds([]))).toBeNull();
    expect(handicapIndex(withRounds([4, 6]))).toBeNull();
    expect(handicapIndex(withRounds([4, 6, 8]))).not.toBeNull();
  });

  it("averages the best two rounds in every five, at 96%", () => {
    // Five rounds: the best two are 0 and 5, average 2.5, times 0.96 = 2.4.
    expect(handicapIndex(withRounds([10, 0, 20, 5, 30]))).toBe(2.4);
  });

  it("only looks at the last twenty rounds", () => {
    const old = Array.from({ length: 10 }, () => -20);
    const recent = Array.from({ length: 20 }, () => 10);
    expect(handicapIndex(withRounds([...old, ...recent]))).toBe(9.6);
  });

  it("falls as a golfer improves, and writes better-than-scratch with a plus", () => {
    const before = handicapIndex(withRounds([18, 18, 18]))!;
    const after = handicapIndex(withRounds([18, 18, 18, 0, 0]))!;
    expect(after).toBeLessThan(before);
    expect(formatIndex(12.4)).toBe("12.4");
    expect(formatIndex(-2.4)).toBe("+2.4");
    expect(formatIndex(0)).toBe("0.0");
    expect(formatIndex(null)).toBe("—");
  });
});
