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
    // If this machine's browser cannot create any graphics context at all, the
    // result says nothing about our renderer. Skip visibly rather than fail or pass.
    const hasGraphics = await page.evaluate(
      () => "gpu" in navigator || !!document.createElement("canvas").getContext("webgl2"),
    );
    test.skip(!hasGraphics, "No WebGL 2 or WebGPU available in this environment");
    const backend = page.getByTestId("backend");
    await expect(backend).toHaveText(/^(webgpu|webgl2)$/, { timeout: 30_000 });
    if (mode === "forceWebGL") await expect(backend).toHaveText("webgl2");
    await expect(page.getByTestId("frame-ms")).toBeVisible();
    expect(errors).toEqual([]);
  });
}
