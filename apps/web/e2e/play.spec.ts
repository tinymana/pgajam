import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import type { HudState } from "../src/game/Game";

/**
 * Plays a full three-hole round in a real browser and captures screenshots
 * along the way. The scripted golfer supplies the shots; one stroke is made
 * with a simulated mouse swing to prove the primary control works end to end.
 */
const SHOTS = "test-results/shots";

type DebugState = HudState;

const phase = (page: Page): Promise<string> => page.evaluate(() => window.__arcadeGolf?.state().phase ?? "none");
const state = (page: Page): Promise<DebugState> => page.evaluate(() => window.__arcadeGolf!.state());
const waitPhase = (page: Page, wanted: string[]): Promise<unknown> =>
  page.waitForFunction((list) => list.includes(window.__arcadeGolf?.state().phase ?? ""), wanted, { timeout: 30_000 });

/**
 * Saves a screenshot and, in CI, also writes it to the log as chunked base64
 * so it can be reviewed without downloading artifacts.
 */
async function shot(page: Page, name: string, settle = 700): Promise<void> {
  await page.waitForTimeout(settle);
  const buffer = await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: "jpeg", quality: 72 });
  if (process.env["CI"]) {
    const data = buffer.toString("base64");
    for (let i = 0, part = 0; i < data.length; i += 3000, part++) console.log(`SHOT|${name}|${part}|${data.slice(i, i + 3000)}`);
    console.log(`SHOT-END|${name}`);
  }
}

test("a full round can be played, start to finish", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Play-through runs once, in Chromium");
  test.setTimeout(240_000);
  mkdirSync(SHOTS, { recursive: true });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await waitPhase(page, ["title", "error"]);
  expect(await phase(page)).toBe("title");
  await shot(page, "01-title");

  // Arcade front end, driven by the keyboard like a player would.
  await page.keyboard.press("Enter"); // any key wakes the title
  expect((await state(page)).titleAwake).toBe(true);
  await shot(page, "01b-title-menu");
  await page.keyboard.press("Enter"); // ARCADE PLAY
  await waitPhase(page, ["initials"]);
  await page.keyboard.type("TMS");
  await shot(page, "02-initials");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["card"]);
  await shot(page, "03-player-card");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["menu"]);
  expect((await state(page)).menu?.id).toBe("lobby");
  await shot(page, "03b-lobby-menu");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["intro"]);
  await shot(page, "04-hole-intro", 900);
  await waitPhase(page, ["aim"]);
  await page.waitForTimeout(1500);
  await shot(page, "05-tee-shot-aim");

  // Shot shaping: set the power on the click meter, then hold arrow keys.
  await page.keyboard.press("Space");
  await page.waitForTimeout(450);
  await page.keyboard.press("ArrowLeft"); // before power is set, arrows still aim
  expect((await state(page)).shaping).toBe(false);
  await page.keyboard.press("Space");
  expect((await state(page)).meterStage).toBe("accuracy");
  expect((await state(page)).shaping).toBe(true);
  await page.keyboard.down("ArrowLeft");
  await page.keyboard.down("ArrowDown");
  // Shaping builds per frame, so wait on the result rather than the clock (CI renders in software).
  await expect.poll(async () => (await state(page)).spinX, { timeout: 8000 }).toBeLessThan(-0.6);
  await expect.poll(async () => (await state(page)).spinY, { timeout: 8000 }).toBeGreaterThan(0.6);
  await shot(page, "05b-shaping-draw-spin", 0);
  await page.keyboard.up("ArrowLeft");
  await page.keyboard.up("ArrowDown");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  const released = await state(page);
  expect(released.meterStage).toBe("idle");
  expect(released.spinX).toBe(0);
  expect(released.spinY).toBe(0);
  await page.keyboard.press("c");
  // F flies the camera down the hole; any key brings it back.
  await page.keyboard.press("f");
  expect((await state(page)).flyover).toBe(true);
  await shot(page, "05d-flyover", 2200);
  await page.keyboard.press("f");
  expect((await state(page)).flyover).toBe(false);
  await page.waitForTimeout(600);
  await page.keyboard.press("v");
  await shot(page, "05c-top-view", 1500);
  await page.keyboard.press("v");
  await page.waitForTimeout(1200);
  await page.keyboard.press("g");
  await shot(page, "05e-3d-golfer", 2500);
  await page.keyboard.press("g");
  await page.waitForTimeout(300);

  // One real mouse swing: pull back, push through.
  const box = (await page.locator("canvas").boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height * 0.45;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(cx, cy + i * 18);
  await shot(page, "06-backswing", 120);
  await page.keyboard.down("ArrowRight"); // fade, held through the downswing
  await expect.poll(async () => (await state(page)).spinX, { timeout: 8000 }).toBeGreaterThan(0.6);
  const loaded = await state(page);
  for (let i = 1; i <= 8; i++) await page.mouse.move(cx, cy + 216 - i * 34);
  await page.mouse.up();
  await page.keyboard.up("ArrowRight");
  await page.waitForTimeout(300);
  const mouseSwingWorked = (await phase(page)) === "flight";
  console.log(`mouse swing: stage=${loaded.swingStage} back=${loaded.swingBack.toFixed(2)} launched=${mouseSwingWorked}`);
  if (!mouseSwingWorked) await page.evaluate(() => window.__arcadeGolf!.autoShot());
  await waitPhase(page, ["flight"]);
  // While the ball is in the air, tapping Down adds spin-back and Up takes it off again.
  if (mouseSwingWorked) {
    expect((await state(page)).airSpinOpen).toBe(true);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown"); // a fourth tap is ignored
    expect((await state(page)).airSpin).toBe(3);
    await page.keyboard.press("ArrowUp");
    expect((await state(page)).airSpin).toBe(2);
  }
  await page.evaluate(() => window.__arcadeGolf!.seek(0.3));
  await page.waitForTimeout(1800);
  await shot(page, "07-drive-in-flight");
  await page.evaluate(() => window.__arcadeGolf!.settle());
  await waitPhase(page, ["aim", "holeOut"]);

  // The scripted golfer plays out the round.
  let puttShot = false;
  let fireShot = false;
  for (let guard = 0; guard < 60; guard++) {
    const s = await state(page);
    if (s.phase === "summary") break;
    if (s.phase === "holeOut") {
      await shot(page, `10-hole-${s.holeNumber}-result`);
      if (s.holeNumber === 1) await page.evaluate(() => window.__arcadeGolf!.setMomentum(3));
      await page.evaluate(() => window.__arcadeGolf!.settle());
      await waitPhase(page, ["intro", "summary"]);
      continue;
    }
    if (s.phase === "intro") {
      await page.evaluate(() => window.__arcadeGolf!.settle());
      await waitPhase(page, ["aim"]);
      continue;
    }
    if (s.phase === "aim") {
      if (s.isPutter && !puttShot) {
        puttShot = true;
        await page.waitForTimeout(1500);
        await shot(page, "08-putting");
      }
      if (s.holeNumber === 2 && s.momentum === "fire" && !fireShot) {
        fireShot = true;
        await page.waitForTimeout(1500);
        await shot(page, "11-on-fire-tee");
        await page.evaluate(() => window.__arcadeGolf!.autoShot());
        await page.evaluate(() => window.__arcadeGolf!.seek(0.35));
        await page.waitForTimeout(1800);
        await shot(page, "12-on-fire-flight");
      } else {
        await page.evaluate(() => window.__arcadeGolf!.autoShot());
      }
      await waitPhase(page, ["flight"]);
      await page.evaluate(() => window.__arcadeGolf!.settle());
      await waitPhase(page, ["aim", "holeOut"]);
    }
  }

  const final = await state(page);
  expect(final.phase).toBe("summary");
  expect(final.scores).toHaveLength(3);
  for (const score of final.scores) expect(score).toBeGreaterThan(0);
  await shot(page, "13-summary");
  expect(errors).toEqual([]);
  expect(mouseSwingWorked, "the simulated mouse swing should launch the ball").toBe(true);
});

test("mystery courses generate and play in every biome", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Runs once, in Chromium");
  test.setTimeout(240_000);
  mkdirSync(SHOTS, { recursive: true });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await waitPhase(page, ["title"]);

  for (const biome of ["desert", "links", "parkland"] as const) {
    await page.evaluate((b) => window.__arcadeGolf!.generate(`e2e-${b}`, b), biome);
    await waitPhase(page, ["menu"]);
    const menu = (await state(page)).menu;
    expect(menu?.id).toBe("course");
    expect(menu?.items).toHaveLength(6);
    if (biome === "desert") await shot(page, "20-course-menu", 1200);

    // Play the first hole of a nine-hole round with the scripted golfer.
    await page.evaluate(() => window.__arcadeGolf!.playCourse(9));
    await waitPhase(page, ["intro", "aim"]);
    await page.evaluate(() => window.__arcadeGolf!.settle());
    await waitPhase(page, ["aim"]);
    expect((await state(page)).holeCount).toBe(9);
    await shot(page, `21-${biome}-tee`, 2200);
    await page.keyboard.press("f");
    await shot(page, `22-${biome}-flyover`, 2600);
    await page.keyboard.press("f");
    for (let guard = 0; guard < 14; guard++) {
      const s = await state(page);
      if (s.phase === "holeOut") break;
      await page.evaluate(() => window.__arcadeGolf!.autoShot());
      await waitPhase(page, ["flight"]);
      await page.evaluate(() => window.__arcadeGolf!.settle());
      await waitPhase(page, ["aim", "holeOut"]);
    }
    const done = await state(page);
    expect(done.phase).toBe("holeOut");
    expect(done.scores[0]).toBeGreaterThan(0);
    if (biome === "desert") await shot(page, "23-desert-green");
  }
  expect(errors).toEqual([]);
});
