import { describe, expect, it } from "vitest";
import { BUFF, EMPTY_CAREER, formatIndex, handicapIndex, identity, roundDifferential, type CareerStats } from "./career";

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

describe("identity", () => {
  const played = (extra: Partial<CareerStats>): CareerStats => ({ ...EMPTY_CAREER, holeScores: [0, 0, 0, 0, 0, 0], differentials: [], holes: 12, putts: 26, ...extra });

  it("a golfer with fewer than three holes is a rookie with no edge", () => {
    expect(identity({ ...EMPTY_CAREER, holes: 2 }, 10, 5)).toEqual({ strength: null, nickname: "THE ROOKIE", buff: "" });
  });

  it("a long hitter is The Bomber, with carry as the edge", () => {
    const who = identity(played({ driveCount: 12, driveTotal: 12 * 300, longestDrive: 320 }), 1, 1);
    expect(who.strength).toBe("power");
    expect(who.nickname).toBe("THE BOMBER");
    expect(who.buff).toContain(String(BUFF.powerYards));
  });

  it("training Vision past everything else makes The Owl", () => {
    const flat = played({});
    expect(identity(flat, 1, 5).nickname).toBe("THE OWL");
    expect(identity(flat, 10, 1).nickname).toBe("SILK HANDS");
  });

  it("the name follows the leading strength as it changes", () => {
    const hitter = played({ driveCount: 12, driveTotal: 12 * 300, longestDrive: 320 });
    expect(identity(hitter, 1, 1).nickname).toBe("THE BOMBER");
    // Vision at its top level (worth ten) ties the best a dot can be; a tie goes to the earlier strength.
    expect(identity(hitter, 1, 5).nickname).toBe("THE BOMBER");
    expect(identity(played({}), 1, 5).nickname).toBe("THE OWL");
  });
});
