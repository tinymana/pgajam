import { mkdirSync } from "node:fs";
import { expect, test, devices, type Page } from "@playwright/test";
import type { HudState } from "../src/game/Game";

/**
 * The game on a phone: a touch screen the size of one, held sideways.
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
    const buffer = await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: "jpeg", quality: 72 });
    // On CI the pictures go into the log too, which is how they get looked at.
    if (process.env["CI"]) {
      const data = buffer.toString("base64");
      for (let i = 0, part = 0; i < data.length; i += 3000, part++) console.log(`SHOT|${name}|${part}|${data.slice(i, i + 3000)}`);
      console.log(`SHOT-END|${name}`);
    }
  };

  test("a new golfer's setup and the Long Putt spot pick, by touch", async ({ page }) => {
    // Long: it shares the machine with the full-round test, and a phone-sized page draws slowly there.
    test.setTimeout(1_500_000);
    mkdirSync(SHOTS, { recursive: true });
    // A server where TAP is a brand-new account; everything else answers empty.
    await page.route("**/rest/v1/rpc/*", async (route) => {
      const name = route.request().url().split("/").pop();
      if (name === "teejam_sign_in") await route.fulfill({ json: { ok: true, token: "t-tap", tag: "TAP", created: true, rep: 0, rep_earned: 0, locker: {} } });
      else await route.fulfill({ json: { ok: true, rows: [] } });
    });
    await page.goto("/?detail=low");
    await waitPhase(page, ["title", "error"]);
    await page.evaluate(() => window.__arcadeGolf!.useServer({ url: "https://accounts.test", key: "public" }));
    await page.locator(".title--start").tap();
    await waitPhase(page, ["initials"]);
    for (const letter of ["T", "A", "P"]) await page.locator(".keypad__key", { hasText: new RegExp(`^${letter}$`) }).tap();
    await page.locator(".keypad__key", { hasText: /^OK$/ }).tap();
    await waitPhase(page, ["pin"]);
    for (const digit of ["1", "3", "5", "7"]) await page.locator(".keypad__key", { hasText: new RegExp(`^${digit}$`) }).tap();
    await page.locator(".keypad__key", { hasText: /^OK$/ }).tap();
    await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "setupSex");
    await shot(page, "68-phone-setup-sex");
    // The golfer already on screen (a different one would mean loading a whole new body on a slow machine).
    await page.locator(".menu__label", { hasText: /^MALE$/ }).tap();
    await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "setupHand");
    await page.getByRole("button", { name: "RIGHT-HANDED" }).tap();
    await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "setupBody");
    await shot(page, "68b-phone-setup-golfer", 1200);
    await page.locator(".portrait", { hasText: "GOLFER 1" }).tap();
    await waitPhase(page, ["card"]);
    await page.locator(".career__go").tap();
    await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "setupRep");
    await shot(page, "68c-phone-setup-rep");
    await page.getByRole("button", { name: /LET'S PLAY/ }).tap();
    await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "lobby");

    // Long Putt, as practice: the spot is picked by dragging a finger, and a tap locks it in.
    await page.locator(".lobby__panel", { hasText: "DAILY CHALLENGES" }).tap();
    await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "daily");
    await page.locator(".lobby__panel", { hasText: "LONG PUTT" }).tap();
    await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.title === "LONG PUTT · HORSE");
    await shot(page, "69-phone-putt-board");
    await page.getByRole("button", { name: /TAKE A PUTT/ }).tap();
    await waitPhase(page, ["aim"]);
    expect((await state(page)).contest).toContain("PICK YOUR SPOT");
    const before = (await state(page)).ticker;
    // A finger dragged up the screen moves the ball further out.
    await page.evaluate(() => {
      const canvas = document.querySelector("canvas")!;
      const fire = (type: string, y: number) => canvas.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: "touch", clientX: 400, clientY: y, button: 0, bubbles: true }));
      fire("pointerdown", 300);
      for (let y = 290; y >= 180; y -= 10) fire("pointermove", y);
      fire("pointerup", 180);
    });
    expect((await state(page)).ticker).not.toBe(before);
    await shot(page, "69b-phone-putt-spot", 1500);
    await page.evaluate(() => {
      const canvas = document.querySelector("canvas")!;
      for (const type of ["pointerdown", "pointerup"]) canvas.dispatchEvent(new PointerEvent(type, { pointerId: 8, pointerType: "touch", clientX: 400, clientY: 200, button: 0, bubbles: true }));
    });
    expect((await state(page)).contest).not.toContain("PICK YOUR SPOT");
    await shot(page, "69c-phone-putt-locked", 800);
  });

  test("every screen fits, held sideways", async ({ page }) => {
    // Long: it shares the machine with the full-round test.
    test.setTimeout(1_500_000);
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
    // A skill point goes on by touch, and the card scrolls down to CONTINUE.
    await page.getByRole("button", { name: "Put a point on POWER" }).tap();
    expect((await state(page)).skills.rows[0]?.level).toBe(2);
    await shot(page, "52b-phone-card-skill");
    await page.locator(".career__go").tap();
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
    // The club plate opens the bag; a tap takes a club.
    await page.locator(".plate--pick").tap();
    await expect(page.locator(".bag")).toBeVisible();
    await shot(page, "57b-phone-bag");
    await page.locator(".bag__club", { hasText: "7 IRON" }).tap();
    await expect(page.locator(".bag")).toHaveCount(0);
    expect((await state(page)).clubName).toBe("7 Iron");
    await page.locator(".plate--pick").tap();
    await page.locator(".bag__club", { hasText: "DRIVER" }).tap();
    // Dragging the dot on the dial to the right is a fade.
    const dial = await page.locator(".gauge__pad").boundingBox();
    expect(dial).not.toBeNull();
    await page.touchscreen.tap(dial!.x + dial!.width * 0.85, dial!.y + dial!.height * 0.5);
    expect((await state(page)).spinX).toBeGreaterThan(0);
    await page.locator(".viewtaps button", { hasText: "TOP VIEW" }).tap();
    expect((await state(page)).topView).toBe(true);
    await shot(page, "58-phone-top-view", 1500);

  });

  test.describe("an iPad held upright", () => {
    const tablet = devices["iPad (gen 7)"]!;
    test.use({ viewport: tablet.viewport });

    test("plays upright: no turn-sideways prompt on a tablet", async ({ page }) => {
      test.setTimeout(600_000);
      mkdirSync(SHOTS, { recursive: true });
      await page.goto("/?detail=low&accounts=off");
      await waitPhase(page, ["title", "error"]);
      await page.locator(".title--start").tap();
      await waitPhase(page, ["initials"]);
      for (const letter of ["P", "A", "D"]) await page.locator(".keypad__key", { hasText: new RegExp(`^${letter}$`) }).tap();
      await page.locator(".keypad__key", { hasText: /^OK$/ }).tap();
      await waitPhase(page, ["card"]);
      await page.locator(".career__go").tap();
      await waitPhase(page, ["menu"]);
      await page.locator(".lobby__panel", { hasText: "PLAY" }).first().tap();
      await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "play");
      await page.keyboard.press("Enter");
      await waitPhase(page, ["intro", "aim"]);
      await page.keyboard.press("Enter");
      await waitPhase(page, ["aim"]);
      await expect(page.locator(".rotate")).toBeHidden();
      await shot(page, "68-ipad-upright-aim", 2000);
    });
  });

  test.describe("held upright", () => {
    const upright = devices["Pixel 7"];
    test.use({ viewport: upright.viewport });

    test("every screen fits, held upright", async ({ page }) => {
      test.setTimeout(1_200_000);
      mkdirSync(SHOTS, { recursive: true });
      await page.goto("/?detail=low&accounts=off");
      await waitPhase(page, ["title", "error"]);
      await shot(page, "60-upright-start");
      await page.locator(".title--start").tap();
      await waitPhase(page, ["initials"]);
      for (const letter of ["U", "P", "R"]) await page.locator(".keypad__key", { hasText: new RegExp(`^${letter}$`) }).tap();
      await shot(page, "61-upright-initials");
      await page.locator(".keypad__key", { hasText: /^OK$/ }).tap();
      await waitPhase(page, ["card"]);
      await shot(page, "62-upright-card");
      await page.locator(".career__go").tap();
      await waitPhase(page, ["menu"]);
      await shot(page, "63-upright-clubhouse");
      await page.locator(".lobby__panel", { hasText: "PRO SHOP" }).tap();
      await waitPhase(page, ["locker"]);
      await shot(page, "64-upright-pro-shop", 2500);
      await page.keyboard.press("Escape");
      await waitPhase(page, ["menu"]);
      await page.locator(".lobby__panel", { hasText: "PLAY" }).first().tap();
      await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "play");
      await shot(page, "65-upright-play");
      await page.keyboard.press("Enter");
      await waitPhase(page, ["intro", "aim"]);
      await page.keyboard.press("Enter");
      await waitPhase(page, ["aim"]);
      // The course itself asks for the phone to be turned sideways.
      await expect(page.locator(".rotate")).toBeVisible();
      await shot(page, "66-upright-aim", 2000);
      // A phone locked upright can wave the prompt off and play anyway.
      await page.locator(".rotate__anyway").tap();
      await expect(page.locator(".rotate")).toBeHidden();
      await shot(page, "66b-upright-anyway", 1500);
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "pause");
      await shot(page, "67-upright-paused");
    });
  });
});
