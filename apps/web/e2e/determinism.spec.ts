import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const golden = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../../packages/engine/golden/hashes.json", import.meta.url)), "utf8"),
) as Record<string, string>;

for (const [id, hash] of Object.entries(golden)) {
  test(`determinism corpus "${id}" matches the golden hash in this browser`, async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId(`corpus-hash-${id}`)).toHaveText(hash);
    await expect(page.getByTestId(`corpus-match-${id}`)).toHaveText("matches golden");
  });
}
