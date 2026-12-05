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
  page.waitForFunction((list) => list.includes(window.__arcadeGolf?.state().phase ?? ""), wanted, { timeout: 90_000 });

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
  // Long: it shares the machine with the phone tests.
  test.setTimeout(2_700_000);
  mkdirSync(SHOTS, { recursive: true });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/?detail=low&accounts=off");
  await waitPhase(page, ["title", "error"]);
  expect(await phase(page)).toBe("title");
  await shot(page, "01-title");

  // Arcade front end, driven by the keyboard like a player would.
  await page.keyboard.press("Enter"); // any key goes in from the start screen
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

  // Play holds the three ways onto a course; the Course Portal is a panel menu too, one picture per kind of country.
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "play");
  await shot(page, "03v-play-menu", 400);
  await page.keyboard.press("d");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "biome");
  await page.keyboard.press("d");
  await page.keyboard.press("d");
  expect((await state(page)).menu?.items[(await state(page)).menu?.index ?? 0]?.label).toBe("LINKS");
  await shot(page, "03u-course-portal", 500);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "play");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "lobby");

  // Locker room: dress the golfer from the free starter items, then head out.
  for (let i = 0; i < 3; i++) await page.keyboard.press("s");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["locker"]);
  // It opens on this week's drop; the starter items are in the sections after it.
  expect((await state(page)).locker?.slot).toBe("drop");
  expect((await state(page)).locker?.items).toHaveLength(12);
  await shot(page, "03c-locker-drop", 2500);
  // The pattern shop: every pattern, and one of the loud ones tried on.
  await page.keyboard.press("d");
  expect((await state(page)).locker?.slot).toBe("patterns");
  expect((await state(page)).locker?.items.length).toBeGreaterThan(100);
  for (let i = 0; i < 60; i++) await page.keyboard.press("s");
  await shot(page, "03e-locker-patterns", 2500);
  await page.keyboard.press("d");
  for (let slot = 0; slot < 5; slot++) {
    await page.keyboard.press("s");
    await page.keyboard.press("Enter");
    await page.keyboard.press("d");
  }
  const locker = (await state(page)).locker;
  expect(locker?.slot).toBe("chain");
  // A bag beside him.
  await page.keyboard.press("d");
  expect((await state(page)).locker?.slot).toBe("bag");
  await page.keyboard.press("s");
  await shot(page, "03i-locker-bag", 3000);
  await page.keyboard.press("a");
  // Studio models: a chain, a hat and a pair of shoes tried on.
  for (let i = 0; i < 3; i++) await page.keyboard.press("s");
  await shot(page, "03h-locker-chain", 3000);
  await page.keyboard.press("a");
  await page.keyboard.press("a");
  expect((await state(page)).locker?.slot).toBe("hat");
  for (let i = 0; i < 6; i++) await page.keyboard.press("s");
  await shot(page, "03f-locker-hat", 3000);
  await page.keyboard.press("a");
  expect((await state(page)).locker?.slot).toBe("shoes");
  for (let i = 0; i < 7; i++) await page.keyboard.press("s");
  await shot(page, "03g-locker-shoes", 3000);
  // How every pair of shoes sits on his feet, tried on one after another (logged for checking).
  for (let i = 0; i < 18; i++) {
    await page.waitForTimeout(700);
    const s = await state(page);
    const item = s.locker?.items?.[s.locker.index]?.name ?? "?";
    console.log(`SHOES|him|${item}|${JSON.stringify(await page.evaluate(() => window.__arcadeGolf!.shoes()))}`);
    if (/cloud/i.test(item)) await shot(page, "03g2-locker-cloud-runners", 2000);
    await page.keyboard.press("s");
  }
  await page.keyboard.press("a");
  await page.keyboard.press("a");
  expect((await state(page)).locker?.slot).toBe("top");
  await shot(page, "03d-locker-dressed", 2500);
  await page.keyboard.press("Escape");
  await waitPhase(page, ["menu"]);
  expect((await state(page)).menu?.id).toBe("lobby");
  // Back in the clubhouse on Pro Shop; Play is three to the left, and Quick Play is first inside it.
  for (let i = 0; i < 3; i++) await page.keyboard.press("a");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "play");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["intro"]);
  await shot(page, "04-hole-intro", 900);
  await waitPhase(page, ["aim"]);
  await page.waitForTimeout(1500);
  await shot(page, "05-tee-shot-aim");

  // Shot shape is chosen before the swing: three taps of Left is a full draw.
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
  expect((await state(page)).spinX).toBeLessThan(-0.9);
  expect((await state(page)).shaping).toBe(true);
  await page.keyboard.press("Space");
  await page.waitForTimeout(450);
  await page.keyboard.press("ArrowRight"); // once the swing has started the shape is locked
  expect((await state(page)).spinX).toBeLessThan(-0.9);
  await page.keyboard.press("Space");
  expect((await state(page)).meterStage).toBe("accuracy");
  await shot(page, "05b-shaping-draw-spin", 0);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  const released = await state(page);
  expect(released.meterStage).toBe("idle");
  expect(released.spinX).toBeLessThan(-0.9); // the chosen shape survives a cancelled swing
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

  // The motion-captured swings, held point by point and seen from the front.
  for (const [club, points] of [["driver", [0, -0.5, -1, 0.0001, 0.35, 1]], ["wedge", [-1, 0.0001, 1]], ["putter", [-1, 0.0001, 1]]] as const) {
    const names: Record<number, string> = { 0: "a-address", [-0.5]: "b-halfway-back", [-1]: "c-top", 0.0001: "d-impact", 0.35: "e-through", 1: "f-finish" };
    for (const at of points) {
      await page.evaluate(([c, s]) => window.__arcadeGolf!.swingPose(s, c), [club, at] as const);
      await shot(page, `05f-swing-${club}-${names[at]}`, 400);
    }
  }
  // The feet close up, at address (soles flat, toes not curled) and in the finish (trail heel up on the toes).
  for (const [at, name] of [[0, "address"], [1, "finish"]] as const) {
    await page.evaluate((s) => window.__arcadeGolf!.swingPose(s, "driver", true), at);
    await shot(page, `05i-feet-${name}`, 400);
  }
  await page.evaluate(() => window.__arcadeGolf!.swingPose(null));
  // The waggle at address: a quarter and halfway through (the club back a touch, then home).
  await page.evaluate(() => window.__arcadeGolf!.waggle(0.25));
  await shot(page, "05h-waggle-back", 400);
  await page.evaluate(() => window.__arcadeGolf!.waggle(0.5));
  await shot(page, "05h-waggle-home", 400);
  await page.evaluate(() => window.__arcadeGolf!.waggle(null));
  // His birdie fist pump, close up.
  await page.evaluate(() => window.__arcadeGolf!.celebrate("celebrate"));
  await shot(page, "05g-him-fist-pump", 1200);
  await page.evaluate(() => window.__arcadeGolf!.celebrate(null));

  // One real mouse swing: pull back, push through.
  const box = (await page.locator("canvas").boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height * 0.45;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(cx, cy + i * 18);
  await shot(page, "06-backswing", 120);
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
        // On the green a full swing is scaled to the putt, so the notch for the hole sits two-thirds round the gauge.
        const putt = await state(page);
        if (putt.powerTarget < 0.95) expect(putt.powerTarget).toBeCloseTo(2 / 3, 1);
        expect(putt.powerFull).toContain("FT");
        await shot(page, "08-putting");
        // A perfect swing's gold burst on the gauge, caught mid-flare.
        await page.evaluate(() => {
          document.body.classList.add("hold-burst");
          window.__arcadeGolf!.perfectBurst();
        });
        await shot(page, "08c-perfect-burst", 600);
        await page.evaluate(() => document.body.classList.remove("hold-burst"));
        // Pitch marks, as a hard-landing approach leaves on the green, looked at up close.
        await page.evaluate(() => window.__arcadeGolf!.pitchMarks());
        await shot(page, "08b-pitch-marks", 600);
        // The easter egg: the pointer over a mark fixes it. Held mid-repair (tool levering, dent
        // closing), then let run out: the green clean again and the callout up.
        const fixed = await page.evaluate(() => window.__arcadeGolf!.fixPitchMarks(0.5));
        expect(fixed).toBe(3);
        await shot(page, "08b1-pitch-mark-fixing", 600);
        await page.evaluate(() => window.__arcadeGolf!.fixPitchMarks(null));
        await page.waitForTimeout(2500);
        await shot(page, "08b2-pitch-marks-fixed", 300);
        await page.evaluate(() => window.__arcadeGolf!.releaseCamera());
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
  test.setTimeout(840_000);
  mkdirSync(SHOTS, { recursive: true });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/?detail=low&accounts=off");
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
    // A club up or down during the flyover changes the club and leaves the flyover running.
    const clubBefore = (await state(page)).clubName;
    await page.keyboard.press("s");
    expect((await state(page)).flyover).toBe(true);
    expect((await state(page)).clubName).not.toBe(clubBefore);
    await page.keyboard.press("w");
    expect((await state(page)).flyover).toBe(true);
    await shot(page, `22-${biome}-flyover`, 2600);
    await page.keyboard.press("f");
    // The studio's buildings and creatures round this first loop, each framed from in front.
    const marks = await page.evaluate(() => window.__arcadeGolf!.landmarks());
    expect(marks.length, `${biome} should have landmarks`).toBeGreaterThan(0);
    for (let i = 0; i < Math.min(marks.length, 4); i++) {
      const kind = await page.evaluate((n) => window.__arcadeGolf!.viewLandmark(n), i);
      await shot(page, `23-${biome}-landmark-${i}-${kind}`, 2500);
    }
    await page.evaluate(() => window.__arcadeGolf!.releaseCamera());
    // More trees: woods round the outside of the course (none by the sea), and flowers round the parkland tees.
    const woods = await page.evaluate(() => window.__arcadeGolf!.woods());
    if (biome === "links") expect(woods).toBe(0);
    else expect(woods, `${biome} should have woods round it`).toBeGreaterThan(20);
    if (await page.evaluate(() => window.__arcadeGolf!.lookAtWoods())) await shot(page, `23w-${biome}-woods`, 2500);
    if (biome === "parkland") {
      expect(await page.evaluate(() => window.__arcadeGolf!.teeFlowers())).toBeGreaterThan(5);
      await page.evaluate(() => window.__arcadeGolf!.lookAtTeeFlowers());
      await shot(page, "23f-parkland-tee-flowers", 2000);
    }
    await page.evaluate(() => window.__arcadeGolf!.releaseCamera());
    if (await page.evaluate(() => window.__arcadeGolf!.lookAtPond())) {
      await shot(page, `24-${biome}-pond`, 1500);
      await page.evaluate(() => window.__arcadeGolf!.releaseCamera());
    }
    // Eye height on the tee, facing the sun: the sky's glow and the grass close up.
    await page.evaluate(() => window.__arcadeGolf!.lookAtSun());
    // With glow on, as players see it (test browsers have it off).
    expect(await page.evaluate(() => window.__arcadeGolf!.glow(true))).toBe(true);
    await shot(page, `23-${biome}-sun`, 1500);
    await page.evaluate(() => window.__arcadeGolf!.glow(false));
    // A bunker up close: its sand face, floor and grass lip, and the crisp edges around it.
    if (await page.evaluate(() => window.__arcadeGolf!.lookAtBunker())) await shot(page, `23-${biome}-bunker`, 1500);
    await page.evaluate(() => window.__arcadeGolf!.releaseCamera());
    // The tee shot is filmed by one of the fixed cameras, to see what it sees.
    await page.evaluate((cam) => window.__arcadeGolf!.flightCam(cam), biome === "links" ? ("landing" as const) : ("side" as const));
    for (let guard = 0; guard < 14; guard++) {
      const s = await state(page);
      if (s.phase === "holeOut") break;
      await page.evaluate(() => window.__arcadeGolf!.autoShot());
      await waitPhase(page, ["flight"]);
      if (guard === 0) {
        await shot(page, `25-${biome}-flight-camera`, 2600);
        await page.evaluate(() => window.__arcadeGolf!.flightCam(null));
      }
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

test("the first tee at full detail", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Runs once, in Chromium");
  test.setTimeout(420_000);
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  // Every other test runs with ?detail=low to keep software rendering quick. This one looks at what players get.
  await page.goto("/");
  await waitPhase(page, ["title"]);
  await page.evaluate(() => window.__arcadeGolf!.generate("e2e-parkland", "parkland"));
  await waitPhase(page, ["menu"]);
  await page.evaluate(() => window.__arcadeGolf!.playCourse(9));
  await waitPhase(page, ["intro", "aim"]);
  await page.evaluate(() => window.__arcadeGolf!.settle());
  await waitPhase(page, ["aim"]);
  await shot(page, "30-full-detail-tee", 6000);
  await page.keyboard.press("f");
  await shot(page, "31-full-detail-flyover", 5000);
});

test("patterns printed on a cap and shoes", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Runs once, in Chromium");
  test.setTimeout(420_000);
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  // A locker that already owns two patterns and wears them on a cap and on golf shoes.
  await page.addInitScript(() => {
    const equipped = { hat: "pat-5-cap", shoes: "pat-40-kicks", top: "pat-5-top" };
    window.localStorage.setItem("teejam:locker", JSON.stringify({ owned: ["pat-5", "pat-40"], equipped, lineColor: "#ffe14d" }));
  });
  await page.goto("/?detail=low&accounts=off");
  await waitPhase(page, ["title", "error"]);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["initials"]);
  await page.keyboard.type("TMS");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["card"]);
  await page.keyboard.press("Enter");
  await waitPhase(page, ["menu"]);
  for (let i = 0; i < 3; i++) await page.keyboard.press("s");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["locker"]);
  for (let i = 0; i < 14 && (await state(page)).locker?.slot !== "hat"; i++) await page.keyboard.press("d");
  const hats = (await state(page)).locker;
  expect(hats?.slot).toBe("hat");
  expect(hats?.items.some((item) => item.id === "pat-5-cap" && item.equipped)).toBe(true);
  await shot(page, "03j-locker-printed-cap", 3000);
  for (let i = 0; i < 14 && (await state(page)).locker?.slot !== "shoes"; i++) await page.keyboard.press("a");
  expect((await state(page)).locker?.slot).toBe("shoes");
  await shot(page, "03k-locker-printed-shoes", 3000);
});

test("spending skill points on the player card", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Runs once, in Chromium");
  test.setTimeout(240_000);
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/?detail=low&accounts=off");
  await waitPhase(page, ["title", "error"]);
  await page.keyboard.press("Enter");
  await waitPhase(page, ["initials"]);
  await page.keyboard.type("SKL");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["card"]);
  let skills = (await state(page)).skills;
  expect(skills.free).toBe(3);
  expect(skills.rows.map((row) => row.level)).toEqual([1, 1, 1, 1, 1, 1]);
  await shot(page, "03s-skills-new", 800);
  // Two free points on Power, one on Recovery; a fourth costs rep this golfer hasn't got.
  await page.keyboard.press("d");
  await page.keyboard.press("d");
  for (let i = 0; i < 3; i++) await page.keyboard.press("s");
  await page.keyboard.press("d");
  await page.keyboard.press("d");
  skills = (await state(page)).skills;
  expect(skills.free).toBe(0);
  expect(skills.rows.map((row) => row.level)).toEqual([3, 1, 1, 2, 1, 1]);
  expect(skills.rows[3]?.price).toBe(4500);
  await shot(page, "03t-skills-spent", 500);
  // A level put on by mistake comes back off before leaving the card.
  await page.keyboard.press("a");
  expect((await state(page)).skills.free).toBe(1);
  await page.keyboard.press("d");
  // Kept with the career between visits, and from then on kept for good.
  await page.reload();
  await waitPhase(page, ["title", "error"]);
  await page.keyboard.press("Enter");
  await waitPhase(page, ["initials"]);
  await page.keyboard.type("SKL");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["card"]);
  expect((await state(page)).skills.rows.map((row) => row.level)).toEqual([3, 1, 1, 2, 1, 1]);
  await page.keyboard.press("a");
  expect((await state(page)).skills.rows[0]?.level).toBe(3);

  // In the clubhouse the mouse picks a panel and stays on it, however the panels open around it.
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "lobby");
  const panel = (await page.locator(".lobby__panel", { hasText: "PRO SHOP" }).first().boundingBox())!;
  await page.mouse.move(panel.x + panel.width / 2, panel.y + panel.height / 2, { steps: 4 });
  await page.waitForTimeout(700);
  expect((await state(page)).menu?.index).toBe(3);
  const seen = new Set<number>();
  for (let i = 0; i < 12; i++) {
    await page.mouse.move(panel.x + panel.width / 2 + (i % 2), panel.y + panel.height / 2);
    await page.waitForTimeout(60);
    seen.add((await state(page)).menu?.index ?? -1);
  }
  expect([...seen]).toEqual([3]);
});

test("daily challenges: long putt and longest drive, as practice", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Runs once, in Chromium");
  test.setTimeout(600_000);
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/?detail=low&accounts=off");
  await waitPhase(page, ["title", "error"]);
  await page.keyboard.press("Enter");
  await waitPhase(page, ["initials"]);
  await page.keyboard.type("TDC");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["card"]);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "lobby");
  for (let i = 0; i < 4; i++) await page.keyboard.press("d");
  expect((await state(page)).menu?.items[(await state(page)).menu?.index ?? 0]?.label).toBe("DAILY CHALLENGES");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "daily");
  expect((await state(page)).menu?.items.map((item) => item.label)).toEqual(["CLOSEST TO THE PIN", "LONG PUTT", "LONGEST DRIVE", "BACK"]);
  await shot(page, "05a-daily-menu", 800);

  // Long putt: one putt across the green, nearest the cup wins.
  await page.keyboard.press("d");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.title === "LONG PUTT · HORSE");
  await shot(page, "05f9-putt-board", 600);
  await page.keyboard.press("Enter");
  await waitPhase(page, ["aim"]);
  expect((await state(page)).isPutter).toBe(true);
  // HORSE: pick the spot first. Up moves the ball further out (shift: five feet a press).
  expect((await state(page)).contest).toContain("PICK YOUR SPOT");
  await shot(page, "05g0-putt-spot-start", 2500);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowUp");
  await page.keyboard.press("ArrowRight");
  await shot(page, "05g1-putt-spot-moved", 1200);
  await page.keyboard.press("Enter");
  expect((await state(page)).contest).not.toContain("PICK YOUR SPOT");
  await shot(page, "05g-putt-green", 1500);
  expect(await page.evaluate(() => window.__arcadeGolf!.autoShot())).toBe(true);
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__arcadeGolf!.settle());
  await waitPhase(page, ["pinDone"]);
  await shot(page, "05h-putt-result", 500);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "dailyBoard");

  // Longest drive: one drive, no target; every yard counts if it stops on the fairway.
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "daily");
  await page.keyboard.press("d");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.title?.startsWith("LONGEST DRIVE · ") === true);
  await shot(page, "05d-drive-board", 600);
  await page.keyboard.press("Enter");
  await waitPhase(page, ["aim"]);
  expect((await state(page)).clubName).toBe("Driver");
  // This week's driving range, with a made-up board marked on it: the world record and three others.
  expect(await page.evaluate(() => window.__arcadeGolf!.sampleDriveBoard([318, 296, 284, 271]))).toBe(4);
  await shot(page, "05e-drive-tee", 2500);
  await page.keyboard.press("f");
  await shot(page, "05e1-drive-range-flyover", 2600);
  await page.keyboard.press("f");
  await waitPhase(page, ["aim"]);
  expect(await page.evaluate(() => window.__arcadeGolf!.autoShot())).toBe(true);
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__arcadeGolf!.settle());
  await waitPhase(page, ["pinDone"]);
  expect((await state(page)).pinResult?.title).toMatch(/YDS$/);
  await shot(page, "05f-drive-result", 500);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "dailyBoard");
});

test("playing as her", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Runs once, in Chromium");
  test.setTimeout(600_000);
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });
  // A locker that has chosen her, with a cap, a chain, the golf skirt and golf shoes on.
  await page.addInitScript(() => {
    const equipped = { body: "body-her", hat: "hat-cap", chain: "chain-chaincuban", shoes: "shoes-shoegolf", top: "pat-5-top", bottom: "bottom-skirt" };
    window.localStorage.setItem("teejam:locker", JSON.stringify({ owned: ["pat-5", "hat-cap", "chain-chaincuban", "shoes-shoegolf", "bottom-skirt"], equipped, lineColor: "#ffe14d" }));
  });
  await page.goto("/?detail=low&accounts=off");
  await waitPhase(page, ["title", "error"]);
  await page.keyboard.press("Enter");
  await waitPhase(page, ["initials"]);
  await page.keyboard.type("HER");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["card"]);
  await page.keyboard.press("Enter");
  await waitPhase(page, ["menu"]);
  for (let i = 0; i < 3; i++) await page.keyboard.press("s");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["locker"]);
  for (let i = 0; i < 16 && (await state(page)).locker?.slot !== "body"; i++) await page.keyboard.press("d");
  const golfers = (await state(page)).locker;
  expect(golfers?.slot).toBe("body");
  expect(golfers?.items.find((item) => item.equipped)?.id).toBe("body-her");
  await shot(page, "04a-her-locker", 3500);
  for (let i = 0; i < 16 && (await state(page)).locker?.slot !== "chain"; i++) await page.keyboard.press("a");
  await shot(page, "04b-her-chain", 3000);
  for (let i = 0; i < 16 && (await state(page)).locker?.slot !== "shoes"; i++) await page.keyboard.press("a");
  await shot(page, "04c-her-shoes", 3000);
  console.log(`SHOES|her|${JSON.stringify(await page.evaluate(() => window.__arcadeGolf!.shoes()))}`);
  // Her hands closed round the grip, up close (the glove section looks at the hands).
  for (let i = 0; i < 16 && (await state(page)).locker?.slot !== "glove"; i++) await page.keyboard.press("d");
  await shot(page, "04g-her-hands", 3000);
  // And his.
  for (let i = 0; i < 16 && (await state(page)).locker?.slot !== "body"; i++) await page.keyboard.press("d");
  await page.keyboard.press("s");
  await page.keyboard.press("w");
  const himAt = (await state(page)).locker?.items.findIndex((item) => item.id === "body-him") ?? 0;
  for (let i = 0; i < 4 && ((await state(page)).locker?.index ?? 0) > himAt; i++) await page.keyboard.press("w");
  await page.keyboard.press("Enter");
  for (let i = 0; i < 16 && (await state(page)).locker?.slot !== "glove"; i++) await page.keyboard.press("a");
  await shot(page, "04h-his-hands", 3500);
  // Everything she had on is on him too, shown (it once went missing after a switch).
  expect((await page.evaluate(() => window.__arcadeGolf!.gear())).filter((gear) => gear.visible).map((gear) => gear.key).sort()).toEqual(["cap", "chaincuban", "shoegolf", "skirt"]);
  for (let i = 0; i < 16 && (await state(page)).locker?.slot !== "body"; i++) await page.keyboard.press("d");
  // The other golfers, each in the Pro Shop's view.
  for (const id of ["body-him-2", "body-him-3", "body-him-4", "body-him-5", "body-her-2", "body-her-3", "body-her-4"]) {
    const at = (await state(page)).locker?.items.findIndex((item) => item.id === id) ?? 0;
    for (let i = 0; i < 12 && ((await state(page)).locker?.index ?? 0) < at; i++) await page.keyboard.press("s");
    await page.keyboard.press("Enter");
    await shot(page, `04k-${id.slice(5)}`, 3500);
  }
  // Back to her for the round.
  const herAt = (await state(page)).locker?.items.findIndex((item) => item.id === "body-her") ?? 0;
  for (let i = 0; i < 12 && ((await state(page)).locker?.index ?? 0) > herAt; i++) await page.keyboard.press("w");
  await page.keyboard.press("Enter");

  // Onto the first tee, and the top of a swing.
  await page.keyboard.press("Escape");
  await waitPhase(page, ["menu"]);
  for (let i = 0; i < 3; i++) await page.keyboard.press("a");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "play");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["intro", "aim"]);
  await page.keyboard.press("Enter");
  await waitPhase(page, ["aim"]);
  await shot(page, "04d-her-address", 2500);
  // A birdie's fist pump, and an eagle's jumping one.
  await page.evaluate(() => window.__arcadeGolf!.celebrate("celebrate"));
  await shot(page, "04i-her-fist-pump", 1200);
  await page.evaluate(() => window.__arcadeGolf!.celebrate("jump"));
  await shot(page, "04j-her-jump", 900);
  // Two of the dances (eagles dance; birdies sometimes do).
  await page.evaluate(() => window.__arcadeGolf!.celebrate("dance", "hiphop"));
  await shot(page, "04l-her-dance-hiphop", 1600);
  await page.evaluate(() => window.__arcadeGolf!.celebrate(null));
  await page.evaluate(() => window.__arcadeGolf!.celebrate("dance", "freeze"));
  await shot(page, "04l-her-dance-freeze", 2600);
  await page.evaluate(() => window.__arcadeGolf!.celebrate(null));
  // The putt-victory reaction, for a long putt holed.
  await page.evaluate(() => window.__arcadeGolf!.celebrate("dance", "victory"));
  await shot(page, "04l-her-putt-victory", 2600);
  await page.evaluate(() => window.__arcadeGolf!.celebrate(null));
  expect((await page.evaluate(() => window.__arcadeGolf!.gear())).filter((gear) => gear.visible).map((gear) => gear.key).sort()).toEqual(["cap", "chaincuban", "shoegolf", "skirt"]);
  expect(pageErrors).toEqual([]);
  const box = (await page.locator("canvas").boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height * 0.45;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(cx, cy + i * 18);
  await shot(page, "04e-her-backswing", 120);
  for (let i = 1; i <= 8; i++) await page.mouse.move(cx, cy + 216 - i * 34);
  await page.mouse.up();
  await shot(page, "04f-her-through", 400);
});

/** A tiny JPEG, standing in for a golfer's profile picture. */
const PICTURE = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAwADADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDGooqzYWb312kEZxnlmxkKPWvopSUU5PZHmxTk7IrUV3llp9rYri3iAbGC55Y/j+HTpT7q0t7tNlzEsgHTPUfQ9R0rynm8Oa3Lp/XT/gnd9QlbfU4Cir2rae2nXWwEtG4yjEdvQ+4/wqjXqQnGpFSjszhlFxfKwrovCSqWumKjcAoBxyBz/gK52rmlXpsL1ZiCUI2uB1IP+QfwrHF05VaMoR3NMPNQqKTO5oqOCeG5iEkEiyIe6np9fQ06SRIkLyuqIOrMcAV8q4tO1tT3bq1zG8VKp0+Jio3CUAHHIGD/AICuVrT1zUVv7pfKz5MQIXI6nuf5flWZX1GBpSpUVGW54mKmp1G4hVvyY/7v61Uq/XHmtWcOTkbW+3yPWySjTqc/PFPbdX7iRZgYtC7xsRjKMQcUszPPjz5JJNvTe5OPzoorx/b1b35nf1Pf+q0LW5F9yI/Jj/u/rVZxh2A6A1dqlJ/rG+pr1crq1JzlzSb06s8TOqFKnTi4RS16Kx//2Q==";

test("a brand-new golfer is walked through setup: sex, hand, golfer, skill points, then how rep works", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Runs once, in Chromium");
  test.setTimeout(600_000);
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  // A server where NEW is a brand-new account.
  await page.route("**/rest/v1/rpc/*", async (route) => {
    const name = route.request().url().split("/").pop();
    if (name === "teejam_sign_in") await route.fulfill({ json: { ok: true, token: "t-new", tag: "NEW", created: true, rep: 0, rep_earned: 0, locker: {} } });
    else await route.fulfill({ json: { ok: true, rows: [] } });
  });
  await page.goto("/?detail=low");
  await waitPhase(page, ["title", "error"]);
  await page.evaluate(() => window.__arcadeGolf!.useServer({ url: "https://accounts.test", key: "public" }));
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["initials"]);
  await page.keyboard.type("NEW");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["pin"]);
  await page.keyboard.type("2468");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "setupSex");
  expect((await state(page)).menu?.items.map((item) => item.label)).toEqual(["MALE", "FEMALE"]);
  await shot(page, "02a-setup-sex", 600);
  await page.keyboard.press("s");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "setupHand");
  await shot(page, "02b-setup-hand", 400);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "setupBody");
  // Four of her to pick from, each with a portrait, and BACK.
  expect((await state(page)).menu?.items.length).toBe(5);
  await shot(page, "02c-setup-golfer", 1200);
  await page.keyboard.press("s");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["card"]);
  expect((await state(page)).skills.free).toBe(3);
  await shot(page, "02d-setup-skills", 800);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "setupRep");
  await shot(page, "02e-setup-rep", 600);
  await page.keyboard.press("s");
  await page.keyboard.press("s");
  await page.keyboard.press("s");
  await page.keyboard.press("s");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "lobby");
  await shot(page, "02f-setup-done", 600);
});

test("signing in with initials and a PIN brings the golfer's rep from the server", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Runs once, in Chromium");
  test.setTimeout(900_000);
  mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  // A stand-in for the accounts server: TMS's PIN is 1234 and the account holds 777 rep.
  const saves: unknown[] = [];
  const pinTries: unknown[] = [];
  await page.route("**/rest/v1/rpc/*", async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    const name = route.request().url().split("/").pop();
    if (name === "teejam_sign_in") {
      const right = body["p_tag"] === "TMS" && body["p_pin"] === "1234";
      await route.fulfill({ json: right ? { ok: true, token: "t-1", tag: "TMS", created: false, rep: 777, rep_earned: 900, locker: {} } : { ok: false, reason: "wrong-pin" } });
    } else if (name === "teejam_ctp_board") {
      await route.fulfill({ json: { ok: true, week: 1, left: 5, rows: [{ tag: "ZED", cm: 61, photo: null }, { tag: "TMS", cm: 132, photo: null }], last: { tag: "ABC", cm: 40 } } });
    } else if (name === "teejam_ctp_start") {
      await route.fulfill({ json: { ok: true, week: 1, left: 4 } });
    } else if (name === "teejam_ctp_finish") {
      pinTries.push(body["p_cm"]);
      await route.fulfill({ json: { ok: true } });
    } else if (name === "teejam_challenges") {
      const dare = { id: 4, from: "ABC", to: "TMS", sent: false, open: true, course: "mana-springs", name: "Mana Springs", spec: { kind: "demo" }, holes: 3, from_strokes: 10, from_to_par: -2, to_strokes: null, to_to_par: null };
      const done = { ...dare, id: 3, from: "TMS", to: "ZED", sent: true, open: false, from_strokes: 11, from_to_par: -1, to_strokes: 13, to_to_par: 1 };
      await route.fulfill({ json: { ok: true, rows: [dare, done] } });
    } else if (name === "teejam_games") {
      await route.fulfill({ json: { ok: true, rows: [{ pin: "4827", from: "JAY", name: "Mana Springs", holes: 3, days_left: 6, of: 2, place: 2, mine_to_par: 0, best_tag: "JAY", best_to_par: -1 }] } });
    } else if (name === "teejam_game_open") {
      const right = body["p_pin"] === "4827";
      // Played for skins at 10 rep a hole: hole 1 carried, JAY took 2 (with the carry), TMS took 3.
      const skins = { ante: 10, cards: 2, settled: false, holes: [{ hole: 1, tag: null, worth: 20 }, { hole: 2, tag: "JAY", worth: 40 }, { hole: 3, tag: "TMS", worth: 20 }], players: [{ tag: "JAY", photo: null, card: [4, 3, 4], ante: 30, won: 40, net: 10 }, { tag: "TMS", photo: null, card: [4, 5, 3], ante: 30, won: 20, net: -10 }] };
      await route.fulfill({ json: right ? { ok: true, pin: "4827", from: "JAY", course: "mana-springs", name: "Mana Springs", spec: { kind: "demo", round: "tee-test" }, holes: 3, days_left: 6, played: true, carded: true, skins, board: [{ tag: "JAY", photo: null, strokes: 11, to_par: -1 }, { tag: "TMS", photo: null, strokes: 12, to_par: 0 }] } : { ok: false, reason: "no-such-pin" } });
    } else if (name === "teejam_wager_board") {
      await route.fulfill({ json: { ok: true, pot: 600, mine: 0, stakers: 3, leader: { tag: "ZED", best: 61 }, backing: [{ tag: "ZED", amount: 250 }], bets: [], betsOpen: true } });
    } else if (name === "teejam_online") {
      await route.fulfill({ json: { ok: true, rows: [{ tag: "JAY", photo: null, doing: "PLAYING MANA SPRINGS", ago: 20 }] } });
    } else if (name === "teejam_board") {
      const rows = [{ tag: "ABC", to_par: -3, strokes: 9, photo: PICTURE }, { tag: "TMS", to_par: -2, strokes: 10 }, { tag: "ZED", to_par: 1, strokes: 13 }, { tag: "MOE", to_par: 4, strokes: 16 }];
      await route.fulfill({ json: { ok: true, rows: body["p_week"] ? rows.slice(0, 2) : rows } });
    } else {
      if (name === "teejam_save") saves.push(body);
      await route.fulfill({ json: { ok: true } });
    }
  });
  await page.goto("/?detail=low");
  await waitPhase(page, ["title", "error"]);
  await page.evaluate(() => window.__arcadeGolf!.useServer({ url: "https://accounts.test", key: "public" }));
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["initials"]);
  await page.keyboard.type("TMS");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["pin"]);
  await page.keyboard.type("9999");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().pin?.message.startsWith("WRONG PIN"));
  await page.keyboard.type("12");
  await shot(page, "02b-pin");
  await page.keyboard.type("34");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["card"]);
  const hud = await state(page);
  expect(hud.account).toBe("TMS");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["menu"]);
  for (let i = 0; i < 3; i++) await page.keyboard.press("s");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["locker"]);
  expect((await state(page)).locker?.rep).toBe(777);
  expect(saves.length).toBeGreaterThan(0);

  // The leaderboard, from the lobby: this week first, Enter on the top row switches to all time.
  await page.keyboard.press("Escape");
  await waitPhase(page, ["menu"]);
  // Back in the clubhouse on Pro Shop. Compete (with its badge for the dare waiting) is two to the left.
  expect((await state(page)).dares).toBe(1);
  await shot(page, "03l-clubhouse", 800);
  for (let i = 0; i < 2; i++) await page.keyboard.press("a");
  expect((await state(page)).menu?.items[(await state(page)).menu?.index ?? 0]).toMatchObject({ label: "COMPETE", badge: 1 });
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "compete");
  await shot(page, "03w-compete-menu", 400);
  // Compete holds Multiplayer and the Leaderboard; Closest to the Pin lives under Daily Challenges.
  expect((await state(page)).menu?.items.map((item) => item.label)).toEqual(["MULTIPLAYER", "LEADERBOARD", "BACK"]);
  await page.keyboard.press("d");
  expect((await state(page)).menu?.items[(await state(page)).menu?.index ?? 0]?.label).toBe("LEADERBOARD");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "board" && window.__arcadeGolf!.state().menu?.items.length === 4);
  expect((await state(page)).menu?.items[2]?.label).toContain("TMS");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.items.length === 6);
  expect((await state(page)).menu?.items[0]?.label).toBe("ALL TIME");
  await shot(page, "03m-leaderboard", 500);

  // The weekly closest to the pin, under Daily Challenges: one shot, measured, and back to the board.
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "compete");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "lobby");
  // Back on Compete; Daily Challenges is three to the right, and Closest to the Pin is its first panel.
  for (let i = 0; i < 3; i++) await page.keyboard.press("d");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "daily");
  await page.keyboard.press("Enter");
  // With today's pot and backing a golfer, from the wagers (0013).
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "pin" && window.__arcadeGolf!.state().menu?.items.length === 7);
  expect((await state(page)).menu?.items[0]?.detail).toBe("5 TRIES LEFT TODAY");
  expect((await state(page)).menu?.items.slice(1, 3).map((item) => item.label)).toEqual(["TODAY'S POT: 600 REP", "BACK A GOLFER"]);
  expect((await state(page)).menu?.items[1]?.detail).toContain("LEADING: ZED");
  await shot(page, "03q-closest-to-the-pin", 500);
  await page.keyboard.press("Enter");
  await waitPhase(page, ["aim"]);
  expect((await state(page)).contest).toBe("CLOSEST TO THE PIN · ONE SHOT");
  await shot(page, "03r-pin-shot", 1500);
  await page.evaluate(() => window.__arcadeGolf!.autoShot());
  // The flight is skipped, as in the other tests: the test machines draw too slowly to sit through it.
  await waitPhase(page, ["flight"]);
  await page.evaluate(() => window.__arcadeGolf!.settle());
  await waitPhase(page, ["pinDone"]);
  expect((await state(page)).pinResult?.line).toContain("TRIES LEFT TODAY");
  await shot(page, "03s-pin-result", 600);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "pin", undefined, { timeout: 30_000 });
  expect(pinTries).toHaveLength(1);

  // The options, from the clubhouse: signed in, they offer changing the PIN and signing out.
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "daily");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "lobby");
  // The daily challenges have their own panel in the clubhouse, flagged with the tries left today.
  expect((await state(page)).menu?.items[(await state(page)).menu?.index ?? 0]?.label).toBe("DAILY CHALLENGES");
  await page.keyboard.press("d");
  expect((await state(page)).menu?.items[(await state(page)).menu?.index ?? 0]?.label).toBe("OPTIONS");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "options");
  expect((await state(page)).menu?.items.map((item) => item.label)).toEqual(["MUSIC", "SOUND EFFECTS", "ANNOUNCER", "SWINGS", "CHANGE PIN", "SIGN OUT", "BACK"]);
  await shot(page, "03p-options", 300);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "lobby");

  // Multiplayer, under Compete: a dare from ABC is waiting; taking it starts the same course with the target shown.
  // (Back from Options the clubhouse is on Options; Compete is four to the left.)
  for (let i = 0; i < 4; i++) await page.keyboard.press("a");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "compete");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "duels" && window.__arcadeGolf!.state().menu?.items.length === 7);
  // Start and join a tee time first, then this week's tee times, then who's online (JAY is playing right now), then dares.
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.items[3]?.label === "● JAY");
  const duels = (await state(page)).menu;
  expect(duels?.items.slice(0, 3).map((item) => item.label)).toEqual(["START A TEE TIME", "JOIN A TEE TIME", "TEE TIME 4827"]);
  expect(duels?.items[2]?.detail).toContain("YOU'RE 2ND OF 2");
  expect(duels?.items[3]?.detail).toContain("PLAYING MANA SPRINGS");
  expect(duels?.items[4]?.label).toContain("ABC DARES YOU");
  expect(duels?.items[5]?.label).toBe("WON vs ZED");
  await shot(page, "03n-multiplayer", 500);
  // Joining a tee time by its code: a wrong one says so, the right one opens its board.
  await page.keyboard.press("s");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["rival"]);
  expect((await state(page)).rival?.code).toBe(true);
  await page.keyboard.type("1111");
  await page.waitForFunction(() => window.__arcadeGolf!.state().rival?.message.includes("NO TEE TIME 1111"));
  await shot(page, "03n1-tee-time-code", 300);
  await page.keyboard.type("4827");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "teeTime");
  const tee = (await state(page)).menu;
  expect(tee?.title).toBe("TEE TIME 4827");
  // A skins tee time: the holes and who took them, then each golfer's skins and net rep.
  expect(tee?.subtitle).toContain("SKINS 10 REP A HOLE");
  expect(tee?.items.map((item) => item.label)).toEqual(["TEE OFF", "SHARE THE CODE", "SKINS SO FAR", "JAY", "TMS", "BACK"]);
  expect(tee?.items[2]?.detail).toContain("1 CARRY · 2 JAY · 3 TMS");
  expect(tee?.items[4]).toMatchObject({ chip: "1 SKIN", score: "-10 REP" });
  expect(tee?.items[0]?.detail).toContain("YOUR BEST ROUND COUNTS");
  await shot(page, "03n2-tee-time", 500);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "duels" && window.__arcadeGolf!.state().menu?.items.length === 7);
  for (let i = 0; i < 4; i++) await page.keyboard.press("s");
  await page.keyboard.press("Enter");
  await waitPhase(page, ["intro", "aim"]);
  expect((await state(page)).duel).toMatchObject({ rival: "ABC", rivalStrokes: 10, result: null });
  await page.keyboard.press("Enter");
  await waitPhase(page, ["aim"]);
  await shot(page, "03o-duel-tee", 1500);

  // Two holes over par in a row: the Ice Cold badge sits where the On Fire badge does.
  await page.evaluate(() => window.__arcadeGolf!.setMomentum(-2));
  expect((await state(page)).iceCold).toBe(true);
  await shot(page, "03x-ice-cold", 500);
  // Two perfect swings in a row: the Steamy badge, for heating up.
  await page.evaluate(() => window.__arcadeGolf!.setMomentum(2));
  expect((await state(page)).momentum).toBe("heating");
  await shot(page, "03y-steamy", 500);

  // Escape pauses between shots; quitting goes back to the lobby and leaves the dare open.
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "pause");
  await shot(page, "03t-paused", 300);
  await page.keyboard.press("Enter");
  await waitPhase(page, ["aim"]);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "pause");
  await page.keyboard.press("s");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__arcadeGolf!.state().menu?.id === "lobby");
  expect((await state(page)).duel).toBeNull();
});
