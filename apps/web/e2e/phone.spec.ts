import { mkdirSync } from "node:fs";
import { expect, test, devices, type Page } from "@playwright/test";
import type { HudState } from "../src/game/Game";

/**
 * The game on a phone: a touch screen the size of one, held sideways and then upright.
 * This is mostly here for its screenshots, which are how the phone layouts get looked at.
 */
const SHOTS = "e2e/screenshots";
const phone = devices["Pixel 7 landscape"];

test.describe("on a phone", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Runs once, in Chromium");
  test.use({ viewport: phone.viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: phone.userAgent });

  const state = (page: Page): Promise<HudState> => page.evaluate(() => window.__arcadeGolf!.state());
  const waitPhase = async (page: Page, phases: string[]): Promise<void> => {
    await page.waitForFunction((wanted) => wanted.includes(window.__arcadeGolf?.state().phase ?? ""), phases, { timeout: 120_000 });
  };
  const shot = async (page: Page, name: string, settle = 500): Promise<void> => {
    await page.waitForTimeout(settle);
    await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: "jpeg", quality: 80 });
  };

  test("every screen fits, sideways and upright", async ({ page }) => {
    test.setTimeout(600_000);
    mkdirSync(SHOTS, { recursive: true });
    await page.goto("/?detail=low&accounts=off");
    await waitPhase(page, ["title", "error"]);
    expect((await state(page)).phase).toBe("title");
    await shot(page, "50-phone-start");

    // In by touch: a tap on the start screen, then the on-screen letters.
    await page.locator(".title--start").tap();
    await waitPhase(page, ["initials"]);
    for (const letter of ["T", "M", "S"]) await page.locator(".keypad__key", { hasText: new RegExp(`^${letter}$`) }).tap();
    expect((await state(page)).initials).toBe("TMS");
    await shot(page, "51-phone-initials");
    await page.locator(".keypad__key", { hasText: /^OK$/ }).tap();
    await waitPhase(page, ["card"]);
    await shot(page, "52-phone-card");
    await page.keyboard.press("Enter");
    await waitPhase(page, ["menu"]);
    await shot(page, "53-phone-clubhouse");

    // The Pro Shop: a tap tries an item on, the sections scroll sideways.
    await page.locator(".lobby__panel", { hasText: "PRO SHOP" }).tap();
    await waitPhase(page, ["locker"]);
    await shot(page, "54-phone-pro-shop", 2500);
    const before = (await state(page)).locker?.index;
    await page.locator(".tile").nth(3).tap();
    expect((await state(page)).locker?.index).toBe(3);
    expect(before).not.toBe(3);
    const section = (await state(page)).locker?.slot;
    await page.locator(".locker__tab").nth(2).tap();
    expect((await state(page)).locker?.slot).not.toBe(section);
    await shot(page, "55-phone-pro-shop-tops", 1500);
    await page.locator(".locker__back").tap();
    await waitPhase(page, ["menu"]);

    // Onto the course: the touch buttons, and the dial that takes a finger.
    await page.locator(".lobby__panel", { hasText: "PLAY" }).first().tap();
    await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "play");
    await shot(page, "56-phone-play");
    // Quick Play is already in focus; Enter takes it (a second tap straight after the first was not always taken here).
    await page.keyboard.press("Enter");
    await waitPhase(page, ["intro", "aim"]);
    await page.keyboard.press("Enter");
    await waitPhase(page, ["aim"]);
    await shot(page, "57-phone-aim", 2000);
    // Dragging the dot on the dial to the right is a fade.
    const dial = await page.locator(".gauge__pad").boundingBox();
    expect(dial).not.toBeNull();
    await page.touchscreen.tap(dial!.x + dial!.width * 0.85, dial!.y + dial!.height * 0.5);
    expect((await state(page)).spinX).toBeGreaterThan(0);
    await page.locator(".viewtaps button", { hasText: "TOP VIEW" }).tap();
    expect((await state(page)).topView).toBe(true);
    await shot(page, "58-phone-top-view", 1500);
    await page.locator(".viewtaps button", { hasText: "TOP VIEW" }).tap();

    // The same screens with the phone held upright.
    await page.setViewportSize({ width: phone.viewport.height, height: phone.viewport.width });
    await shot(page, "60-phone-upright-aim", 2000);
    await page.locator(".viewtaps button", { hasText: "MENU" }).tap();
    await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "pause");
    await shot(page, "61-phone-upright-paused");
    await page.keyboard.press("s");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "lobby");
    await shot(page, "62-phone-upright-clubhouse");
    for (let i = 0; i < 3; i++) await page.keyboard.press("s");
    await page.keyboard.press("Enter");
    await waitPhase(page, ["locker"]);
    await shot(page, "63-phone-upright-pro-shop", 2500);
  });
});
