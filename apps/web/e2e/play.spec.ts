import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/**
 * Plays a full three-hole round in a real browser and captures screenshots
 * along the way. The scripted golfer supplies the shots; one stroke is made
 * with a simulated mouse swing to prove the primary control works end to end.
 */
const SHOTS = "test-results/shots";

interface DebugState {
  phase: string;
  isPutter: boolean;
  holeNumber: number;
  strokes: number;
  scores: (number | null)[];
  momentum: string;
  initials: string;
}

declare global {
  interface Window {
    __arcadeGolf?: {
      state(): DebugState;
      start(initials: string): void;
      autoShot(): boolean;
      settle(): void;
      seek(fraction: number): void;
      setMomentum(birdies: number): void;
    };
  }
}

const phase = (page: Page): Promise<string> => page.evaluate(() => window.__arcadeGolf?.state().phase ?? "none");
const state = (page: Page): Promise<DebugState> => page.evaluate(() => window.__arcadeGolf!.state());
const waitPhase = (page: Page, wanted: string[]): Promise<unknown> =>
  page.waitForFunction((list) => list.includes(window.__arcadeGolf?.state().phase ?? ""), wanted, { timeout: 30_000 });

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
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
  await page.keyboard.press("Enter");
  await waitPhase(page, ["initials"]);
  await page.keyboard.type("TMS");
  await shot(page, "02-initials");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["card"]);
  await shot(page, "03-player-card");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["intro"]);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/04-hole-intro.png` });
  await waitPhase(page, ["aim"]);
  await page.waitForTimeout(1500);
  await shot(page, "05-tee-shot-aim");

  // One real mouse swing: pull back, push through.
  const box = (await page.locator("canvas").boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height * 0.45;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(cx, cy + i * 18);
  await page.waitForTimeout(120);
  await page.screenshot({ path: `${SHOTS}/06-backswing.png` });
  for (let i = 1; i <= 8; i++) await page.mouse.move(cx, cy + 216 - i * 34);
  await page.mouse.up();
  await waitPhase(page, ["flight"]);
  await page.evaluate(() => window.__arcadeGolf!.seek(0.45));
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
});
