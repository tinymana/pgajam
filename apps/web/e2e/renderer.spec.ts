import { expect, test } from "@playwright/test";

/**
 * Renderer spike smoke test. Headless CI machines have no real GPU, so this
 * checks that the renderer initialises and draws frames on whatever backend
 * the browser can provide; it does not judge image quality. Visual sign-off
 * on real hardware is a manual step recorded in DECISIONS.md (D-11).
 */
for (const mode of ["default", "forceWebGL"] as const) {
  test(`renderer starts and draws frames (${mode})`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(mode === "forceWebGL" ? "/?forceWebGL=1" : "/");
    const backend = page.getByTestId("backend");
    await expect(backend).toHaveText(/^(webgpu|webgl2)$/, { timeout: 30_000 });
    if (mode === "forceWebGL") await expect(backend).toHaveText("webgl2");
    await expect(page.getByTestId("frame-ms")).toBeVisible();
    expect(errors).toEqual([]);
  });
}
