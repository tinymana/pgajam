import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const golden = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../../packages/engine/golden/hashes.json", import.meta.url)), "utf8"),
) as Record<string, string>;

test("every determinism corpus matches the golden hash in this browser", async ({ page }) => {
  await page.goto("/?debug=1&detail=low");
  for (const [id, hash] of Object.entries(golden)) {
    await expect(page.getByTestId(`corpus-hash-${id}`)).toHaveText(hash, { timeout: 45_000 });
    await expect(page.getByTestId(`corpus-match-${id}`)).toHaveText("matches golden");
  }
});
