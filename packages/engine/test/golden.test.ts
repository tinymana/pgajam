import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { m0CorpusHash } from "../src/selftest";

const goldenPath = fileURLToPath(new URL("../golden/m0.json", import.meta.url));

describe("determinism golden", () => {
  it("M0 corpus hash matches the committed golden value", () => {
    const actual = m0CorpusHash();
    if (process.env["UPDATE_GOLDEN"]) {
      writeFileSync(goldenPath, `${JSON.stringify({ m0CorpusHash: actual }, null, 2)}\n`);
      return;
    }
    const golden = JSON.parse(readFileSync(goldenPath, "utf8")) as { m0CorpusHash: string };
    expect(actual).toBe(golden.m0CorpusHash);
  });

  it("is stable across repeated runs in one process", () => {
    expect(m0CorpusHash()).toBe(m0CorpusHash());
  });
});
