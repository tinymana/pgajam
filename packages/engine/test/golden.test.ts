import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CORPORA, runCorpora } from "../src/selftest";

const goldenPath = fileURLToPath(new URL("../golden/hashes.json", import.meta.url));

describe("determinism golden hashes", () => {
  if (process.env["UPDATE_GOLDEN"]) {
    it("writes new golden hashes", { timeout: 120_000 }, () => {
      writeFileSync(goldenPath, `${JSON.stringify(runCorpora(), null, 2)}\n`);
    });
    return;
  }

  const golden = JSON.parse(readFileSync(goldenPath, "utf8")) as Record<string, string>;

  for (const corpus of CORPORA) {
    it(`${corpus.id} (${corpus.title}) matches the committed hash`, { timeout: 60_000 }, () => {
      expect(corpus.run()).toBe(golden[corpus.id]);
    });
  }

  it("is stable across repeated runs in one process", { timeout: 60_000 }, () => {
    expect(runCorpora()).toEqual(runCorpora());
  });
});
