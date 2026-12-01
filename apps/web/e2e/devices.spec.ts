import { mkdirSync } from "node:fs";
import { expect, test, devices, type Page } from "@playwright/test";
import type { HudState } from "../src/game/Game";

/**
 * A last look on real phone sizes, old and new: each one goes in by touch, through the card and
 * the clubhouse, onto the first tee, and (on the Android ones, where a finger can be driven) swings
 * by touch. Run as the phones-android project in Chromium and the phones-ios project in WebKit, the
 * engine iPhones use. Mostly here for its screenshots.
 */
const SHOTS = "e2e/screenshots";
const ANDROID = ["Moto G4 landscape", "Galaxy S9+ landscape", "Pixel 7 landscape", "Pixel 10 Pro XL landscape"];
const IOS = ["iPhone SE landscape", "iPhone 12 Mini landscape", "iPhone 17 Pro Max landscape"];

const state = (page: Page): Promise<HudState> => page.evaluate(() => window.__arcadeGolf!.state());
const waitPhase = async (page: Page, phases: string[]): Promise<void> => {
  await page.waitForFunction((wanted) => wanted.includes(window.__arcadeGolf?.state().phase ?? ""), phases, { timeout: 180_000 });
};
const shot = async (page: Page, name: string, settle = 600): Promise<void> => {
  await page.waitForTimeout(settle);
  const buffer = await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: "jpeg", quality: 70 });
  if (process.env["CI"]) {
    const data = buffer.toString("base64");
    for (let i = 0, part = 0; i < data.length; i += 3000, part++) console.log(`SHOT|${name}|${part}|${data.slice(i, i + 3000)}`);
    console.log(`SHOT-END|${name}`);
  }
};

/** A finger pulled down and pushed back up through where it started: a swing, sent as real touches. */
async function touchSwing(page: Page): Promise<void> {
  const box = (await page.locator("canvas").boundingBox())!;
  const x = box.x + box.width * 0.5;
  const y = box.y + box.height * 0.3;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", py: number): Promise<unknown> => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: py }] });
  await touch("touchStart", y);
  for (let i = 1; i <= 12; i++) {
    await touch("touchMove", y + i * 18);
    await page.waitForTimeout(16);
  }
  for (let i = 1; i <= 8; i++) {
    await touch("touchMove", y + 216 - i * 34);
    await page.waitForTimeout(8);
  }
  await touch("touchEnd", y - 56);
}

for (const name of [...ANDROID, ...IOS]) {
  const android = ANDROID.includes(name);
  const slug = name.replace(" landscape", "").replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  test.describe(name, () => {
    test.skip(({ browserName }) => (android ? browserName !== "chromium" : browserName !== "webkit"), android ? "Android phones run in Chromium" : "iPhones run in WebKit");
    // The device's own engine is set by the project, so only its size, touch and screen are taken.
    const { viewport, deviceScaleFactor, isMobile, hasTouch, userAgent } = devices[name]!;
    test.use({ viewport, deviceScaleFactor, isMobile, hasTouch, userAgent });

    test(`plays by touch on ${name}`, async ({ page }) => {
      test.setTimeout(600_000);
      mkdirSync(SHOTS, { recursive: true });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto("/?detail=low&accounts=off");
      await waitPhase(page, ["title", "error"]);
      expect((await state(page)).phase).toBe("title");
      await page.locator(".title--start").tap();
      await waitPhase(page, ["initials"]);
      for (const letter of ["D", "E", "V"]) await page.locator(".keypad__key", { hasText: new RegExp(`^${letter}$`) }).tap();
      await page.locator(".keypad__key", { hasText: /^OK$/ }).tap();
      await waitPhase(page, ["card"]);
      await shot(page, `70-${slug}-card`);
      await page.locator(".career__go").tap();
      await waitPhase(page, ["menu"]);
      await shot(page, `71-${slug}-clubhouse`);
      await page.locator(".lobby__panel", { hasText: "PLAY" }).first().tap();
      await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "play");
      await page.keyboard.press("Enter");
      await waitPhase(page, ["intro", "aim"]);
      await page.keyboard.press("Enter");
      await waitPhase(page, ["aim"]);
      await shot(page, `72-${slug}-tee`, 2000);
      if (android) {
        await touchSwing(page);
        await waitPhase(page, ["flight", "holeOut"]);
        await shot(page, `73-${slug}-swing`, 900);
        // A real swing, not a dribble or a wild one: the pull is read in page pixels on every phone.
        const read = (await state(page)).swingRead;
        expect(read?.power ?? 0).toBeGreaterThan(60);
      }
      expect(errors).toEqual([]);
    });
  });
}

// Auto-quality, switched on (test browsers have it off so their screenshots stay sharp): on a slow
// software-drawn "phone" it should trade resolution for frame rate, never below its floor.
test.describe("auto-quality", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Run once, in the Android project");
  const { viewport, deviceScaleFactor, isMobile, hasTouch, userAgent } = devices["Pixel 7 landscape"]!;
  test.use({ viewport, deviceScaleFactor, isMobile, hasTouch, userAgent });
  test("scales the render resolution to hold the frame rate", async ({ page }) => {
    test.setTimeout(300_000);
    mkdirSync(SHOTS, { recursive: true });
    await page.goto("/?autoq=1&accounts=off");
    await waitPhase(page, ["title", "error"]);
    const start = await page.evaluate(() => window.__arcadeGolf!.quality());
    expect(start.auto).toBe(true);
    // The stepping itself is unit-tested (quality.test.ts): software drawing here can be slower
    // than a frame a second, too slow to fill a check. This makes sure it is wired up and in bounds.
    await page.waitForTimeout(10_000);
    const after = await page.evaluate(() => window.__arcadeGolf!.quality());
    console.log(`AUTOQ|start ${start.pixelRatio}|after ${after.pixelRatio}|median ${after.median}ms|${after.log.join(" ")}`);
    expect(after.pixelRatio).toBeGreaterThanOrEqual(0.75);
    expect(after.pixelRatio).toBeLessThanOrEqual(start.pixelRatio);
    await shot(page, "79-autoquality-title");
  });
});
