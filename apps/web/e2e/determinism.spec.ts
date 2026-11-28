import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const golden = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../../packages/engine/golden/m0.json", import.meta.url)), "utf8"),
) as { m0CorpusHash: string };

test("engine determinism corpus matches the golden hash in this browser", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("corpus-hash")).toHaveText(golden.m0CorpusHash);
  await expect(page.getByTestId("corpus-match")).toHaveText("matches golden");
});
