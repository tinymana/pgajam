import { describe, expect, it } from "vitest";
import { answerChallenge, board, feetInches, pinBoard, pinClaim, pinFinish, pinStart, changePin, profile, resume, saveProfile, challenges, cleanTag, outcome, sendChallenge, load, myPhoto, postScore, roundStart, dailyStart, dailyFinish, dailyBoard, driveBoard, driveFinish, puttBet, puttBoard, puttClaim, puttFinish, puttStart, wagerBack, wagerBoard, wagerStake, createTeeTime, openTeeTime, skinsCard, skinsClose, online, ping, setPhoto, reconcile, save, signIn, validPin, validTag, type Save } from "./account";

const SERVER = { url: "https://example.test", key: "public-key" };
const answer = (body: unknown, ok = true) => {
  const calls: { url: string; body: unknown; headers: Record<string, string> }[] = [];
  const fetcher = async (url: string, init: { method: string; headers: Record<string, string>; body: string }) => {
    calls.push({ url, body: JSON.parse(init.body), headers: init.headers });
    return { ok, json: async () => body };
  };
  return { fetcher, calls };
};

describe("accounts", () => {
  it("tags are capitals and digits, three to twelve long; PINs are four digits", () => {
    expect(cleanTag(" t.m-s ")).toBe("TMS");
    expect(validTag("TM")).toBe(false);
    expect(validTag("TINYMANA2026")).toBe(true);
    expect(validPin("0420")).toBe(true);
    expect(validPin("42")).toBe(false);
  });

  it("a bad tag or PIN never reaches the server", async () => {
    const { fetcher, calls } = answer({});
    expect(await signIn(SERVER, "a", "1234", undefined, fetcher)).toEqual({ ok: false, reason: "tag" });
    expect(await signIn(SERVER, "TMS", "12", undefined, fetcher)).toEqual({ ok: false, reason: "pin" });
    expect(calls).toHaveLength(0);
  });

  it("signing in sends the tag and PIN and returns the golfer's save", async () => {
    const { fetcher, calls } = answer({ ok: true, token: "t-1", tag: "TMS", created: false, rep: 500, rep_earned: 900, locker: { owned: ["pat-5"] } });
    const result = await signIn(SERVER, "tms", "1234", undefined, fetcher);
    expect(result).toMatchObject({ ok: true, token: "t-1", tag: "TMS", created: false, rep: 500, repEarned: 900 });
    expect(calls[0]!.url).toBe("https://example.test/rest/v1/rpc/teejam_sign_in");
    expect(calls[0]!.body).toEqual({ p_tag: "TMS", p_pin: "1234", p_email: null });
    expect(calls[0]!.headers["apikey"]).toBe("public-key");
  });

  it("a wrong PIN, a locked tag and an unreachable server are told apart", async () => {
    expect(await signIn(SERVER, "TMS", "1234", undefined, answer({ ok: false, reason: "wrong-pin" }).fetcher)).toEqual({ ok: false, reason: "wrong-pin" });
    expect(await signIn(SERVER, "TMS", "1234", undefined, answer({ ok: false, reason: "locked", seconds: 280 }).fetcher)).toEqual({ ok: false, reason: "locked", seconds: 280 });
    expect(await signIn(SERVER, "TMS", "1234", undefined, answer({}, false).fetcher)).toEqual({ ok: false, reason: "offline" });
    const missing = async () => ({ ok: false, status: 404, json: async () => ({ code: "PGRST202" }) });
    expect(await signIn(SERVER, "TMS", "1234", undefined, missing)).toEqual({ ok: false, reason: "setup" });
    const broken = async (): Promise<never> => {
      throw new Error("no network");
    };
    expect(await signIn(SERVER, "TMS", "1234", undefined, broken)).toEqual({ ok: false, reason: "offline" });
  });

  it("loading and saving go through the session token", async () => {
    expect(await load(SERVER, "t-1", answer({ ok: true, rep: 5, rep_earned: 9, locker: {} }).fetcher)).toEqual({ rep: 5, repEarned: 9, locker: {} });
    expect(await load(SERVER, "t-1", answer({ ok: false, reason: "session" }).fetcher)).toBeNull();
    const { fetcher, calls } = answer({ ok: true });
    expect(await save(SERVER, "t-1", { rep: 40, repEarned: 30, locker: {} }, fetcher)).toBe(true);
    // Lifetime rep can never be sent lower than the balance.
    expect(calls[0]!.body).toMatchObject({ p_token: "t-1", p_rep: 40, p_rep_earned: 40 });
    expect(await save(SERVER, "t-1", { rep: 1, repEarned: 1, locker: {} }, answer({ ok: false, reason: "session" }).fetcher)).toBe(false);
  });

  it("a round is posted with the session, and a board comes back best first as the server sent it", async () => {
    const posted = answer({ ok: true });
    expect(await postScore(SERVER, "t-1", "mana-springs", 3, 10, -2, 42, posted.fetcher)).toBe(true);
    expect(posted.calls[0]!.body).toEqual({ p_token: "t-1", p_course: "mana-springs", p_holes: 3, p_strokes: 10, p_to_par: -2, p_ticket: 42 });
    expect(await postScore(SERVER, "t-1", "mana-springs", 3, 10, -2, 42, answer({ ok: false, reason: "too-soon" }).fetcher)).toBe(false);
    // The ticket a round starts with.
    const started = answer({ ok: true, ticket: 42 });
    expect(await roundStart(SERVER, "t-1", "mana-springs", 3, started.fetcher)).toBe(42);
    expect(started.calls[0]!.body).toEqual({ p_token: "t-1", p_course: "mana-springs", p_holes: 3 });
    expect(await roundStart(SERVER, "t-1", "mana-springs", 3, answer({ ok: false, reason: "too-many" }).fetcher)).toBeNull();
    const rows = [{ tag: "ABC", to_par: -2, strokes: 10, at: "x", photo: "data:image/jpeg;base64,AAAA" }, { tag: "TMS", to_par: -1, strokes: 11, at: "y", photo: "javascript:alert(1)" }];
    const asked = answer({ ok: true, rows });
    expect(await board(SERVER, "mana-springs", true, asked.fetcher)).toEqual([{ tag: "ABC", toPar: -2, strokes: 10, photo: "data:image/jpeg;base64,AAAA" }, { tag: "TMS", toPar: -1, strokes: 11, photo: null }]);
    expect(asked.calls[0]!.body).toEqual({ p_course: "mana-springs", p_week: true, p_limit: 10 });
    expect(await board(SERVER, "mana-springs", false, answer({}, false).fetcher)).toBeNull();
    expect(await board(SERVER, "mana-springs", false, answer({ ok: true, rows: [] }).fetcher)).toEqual([]);
  });

  it("a profile picture is only ever a small JPEG, going up or coming down", async () => {
    const sent = answer({ ok: true });
    expect(await setPhoto(SERVER, "t-1", "data:image/jpeg;base64,AAAA", sent.fetcher)).toBe(true);
    expect(await setPhoto(SERVER, "t-1", "data:image/png;base64,AAAA", sent.fetcher)).toBe(false);
    expect(await setPhoto(SERVER, "t-1", null, sent.fetcher)).toBe(true);
    expect(sent.calls).toHaveLength(2);
    expect(await myPhoto(SERVER, "t-1", answer({ ok: true, photo: "data:image/jpeg;base64,AAAA" }).fetcher)).toBe("data:image/jpeg;base64,AAAA");
    expect(await myPhoto(SERVER, "t-1", answer({ ok: true, photo: "https://example.test/x.jpg" }).fetcher)).toBeNull();
    expect(await myPhoto(SERVER, "t-1", answer({ ok: true, photo: null }).fetcher)).toBeNull();
  });

  it("a challenge is sent to a tag, listed, answered and scored", async () => {
    const round = { course: "mana-springs", name: "Mana Springs", spec: { kind: "demo" } as const, holes: 3, strokes: 10, toPar: -2 };
    const sent = answer({ ok: true, id: 1 });
    expect(await sendChallenge(SERVER, "t-1", "abc", round, sent.fetcher)).toEqual({ ok: true });
    expect(sent.calls[0]!.body).toMatchObject({ p_token: "t-1", p_to_tag: "ABC", p_course: "mana-springs", p_spec: { kind: "demo" }, p_holes: 3, p_strokes: 10, p_to_par: -2 });
    expect(await sendChallenge(SERVER, "t-1", "NOB", round, answer({ ok: false, reason: "no-such-tag" }).fetcher)).toEqual({ ok: false, reason: "no-such-tag" });
    expect(await sendChallenge(SERVER, "t-1", "NOB", round, answer({}, false).fetcher)).toEqual({ ok: false, reason: "offline" });

    const row = { id: 7, from: "TMS", to: "ABC", sent: false, open: true, course: "g3:links:s1:01", name: "Gull Point", spec: { kind: "gen", seed: "s1", biome: "links", loops: [0, 1], version: "3" }, holes: 6, from_strokes: 22, from_to_par: -2, to_strokes: null, to_to_par: null };
    const listed = await challenges(SERVER, "t-2", answer({ ok: true, rows: [row, { ...row, id: 8, spec: { kind: "gen", seed: "s1", biome: "links", loops: [9] } }] }).fetcher);
    expect(listed?.[0]).toMatchObject({ id: 7, from: "TMS", open: true, sent: false, spec: { kind: "gen", seed: "s1", loops: [0, 1] }, fromToPar: -2, toStrokes: null });
    // A course that cannot be built again is listed but cannot be played.
    expect(listed?.[1]?.spec).toBeNull();
    expect(await challenges(SERVER, "t-2", answer({ ok: false, reason: "session" }).fetcher)).toBeNull();
    // The round's seed comes with it, so the answer is played in the same wind.
    const seeded = await challenges(SERVER, "t-2", answer({ ok: true, rows: [{ ...row, spec: { kind: "demo", round: "round-TMS-4-2" } }] }).fetcher);
    expect(seeded?.[0]?.spec).toEqual({ kind: "demo", round: "round-TMS-4-2" });

    const answered = answer({ ok: true });
    expect(await answerChallenge(SERVER, "t-2", 7, 21, -3, answered.fetcher)).toBe(true);
    expect(answered.calls[0]!.body).toEqual({ p_token: "t-2", p_id: 7, p_strokes: 21, p_to_par: -3 });

    const base = listed![0]!;
    expect(outcome(base)).toBeNull();
    expect(outcome({ ...base, open: false, toStrokes: 21, toToPar: -3 })).toBe("won");
    expect(outcome({ ...base, open: false, toStrokes: 21, toToPar: -3, sent: true })).toBe("lost");
    expect(outcome({ ...base, open: false, toStrokes: 22, toToPar: -2 })).toBe("tied");
  });

  it("a saved session is picked back up, or found gone, or the server is out of reach", async () => {
    expect(await resume(SERVER, "t-1", answer({ ok: true, rep: 5, rep_earned: 9, locker: {} }).fetcher)).toEqual({ state: "ok", save: { rep: 5, repEarned: 9, locker: {} } });
    expect(await resume(SERVER, "t-1", answer({ ok: false, reason: "session" }).fetcher)).toEqual({ state: "gone" });
    expect(await resume(SERVER, "t-1", answer({}, false).fetcher)).toEqual({ state: "offline" });
  });

  it("career and heat go up and come down; a PIN is changed with the old one", async () => {
    const up = answer({ ok: true });
    expect(await saveProfile(SERVER, "t-1", { rounds: 4 }, { fireShots: 2 }, up.fetcher)).toBe(true);
    expect(up.calls[0]!.body).toEqual({ p_token: "t-1", p_career: { rounds: 4 }, p_momentum: { fireShots: 2 } });
    expect(await profile(SERVER, "t-1", answer({ ok: true, career: { rounds: 4 }, momentum: null }).fetcher)).toEqual({ career: { rounds: 4 }, momentum: null });
    expect(await profile(SERVER, "t-1", answer({ ok: false, reason: "session" }).fetcher)).toBeNull();
    const changed = answer({ ok: true });
    expect(await changePin(SERVER, "t-1", "1234", "4321", changed.fetcher)).toBe("ok");
    expect(changed.calls[0]!.body).toEqual({ p_token: "t-1", p_old_pin: "1234", p_new_pin: "4321" });
    expect(await changePin(SERVER, "t-1", "1234", "43", changed.fetcher)).toBe("pin");
    expect(changed.calls).toHaveLength(1);
    expect(await changePin(SERVER, "t-1", "0000", "4321", answer({ ok: false, reason: "wrong-pin" }).fetcher)).toBe("wrong-pin");
  });

  it("closest to the pin: distances read as golfers say them, tries are spent, the board and winnings come back", async () => {
    expect(feetInches(0)).toBe("IN THE HOLE");
    expect(feetInches(20)).toBe("8 IN");
    expect(feetInches(130)).toBe("4 FT 3 IN");
    expect(await pinStart(SERVER, "t-1", answer({ ok: true, week: 2969, left: 4 }).fetcher)).toEqual({ ok: true, left: 4 });
    expect(await pinStart(SERVER, "t-1", answer({ ok: false, reason: "no-tries", left: 0 }).fetcher)).toEqual({ ok: false, left: 0 });
    expect(await pinStart(SERVER, "t-1", answer({}, false).fetcher)).toBeNull();
    const done = answer({ ok: true });
    expect(await pinFinish(SERVER, "t-1", 129.6, done.fetcher)).toBe(true);
    expect(await pinFinish(SERVER, "t-1", null, done.fetcher)).toBe(true);
    expect(done.calls.map((made) => (made.body as { p_cm: unknown }).p_cm)).toEqual([130, null]);
    const got = await pinBoard(SERVER, null, answer({ ok: true, week: 2969, left: 3, rows: [{ tag: "TMS", cm: 88, photo: null }], last: { tag: "ABC", cm: 40 } }).fetcher);
    expect(got).toEqual({ rows: [{ tag: "TMS", cm: 88, photo: null }], left: 3, last: { tag: "ABC", cm: 40 } });
    expect(await pinClaim(SERVER, "t-1", answer({ ok: true, rep: 1000, weeks: 1 }).fetcher)).toBe(1000);
    expect(await pinClaim(SERVER, "t-1", answer({ ok: false, reason: "session" }).fetcher)).toBe(0);
  });

  it("on sign-in a copy is kept whole, and nobody is handed someone else's progress", () => {
    const device: Save = { rep: 100, repEarned: 400, locker: {} };
    const server: Save = { rep: 900, repEarned: 2000, locker: {} };
    const empty: Save = { rep: 0, repEarned: 0, locker: {} };
    // Progress made before anyone signed in goes to the first golfer to do so.
    expect(reconcile(device, empty, true, null, "TMS")).toEqual({ keep: "device", save: device });
    expect(reconcile(device, server, false, null, "TMS").keep).toBe("server");
    expect(reconcile(server, device, false, null, "TMS").keep).toBe("device");
    // A golfer's own device can be ahead of the server after playing offline.
    expect(reconcile(server, device, false, "TMS", "TMS").keep).toBe("device");
    expect(reconcile(device, device, false, "TMS", "TMS").keep).toBe("server");
    // Another golfer's progress stays theirs, even for a brand-new account.
    expect(reconcile(server, empty, true, "TMS", "ABC")).toEqual({ keep: "server", save: empty });
    expect(reconcile(server, device, false, "TMS", "ABC")).toEqual({ keep: "server", save: device });
  });

  it("daily challenges: a try is started, its score recorded, and the board read", async () => {
    const started = answer({ ok: true, id: 12, left: 4 });
    expect(await dailyStart(SERVER, "t-1", "drive", started.fetcher)).toEqual({ id: 12, left: 4 });
    expect(started.calls[0]!.body).toEqual({ p_token: "t-1", p_kind: "drive" });
    expect(await dailyStart(SERVER, "t-1", "drive", answer({ ok: false, reason: "no-tries", left: 0 }).fetcher)).toBeNull();
    const finished = answer({ ok: true });
    expect(await dailyFinish(SERVER, "t-1", 12, 225.4, finished.fetcher)).toBe(true);
    expect(finished.calls[0]!.body).toEqual({ p_token: "t-1", p_id: 12, p_score: 225 });
    const board = await dailyBoard(SERVER, "t-1", "drive", answer({ ok: true, left: 3, rows: [{ tag: "IAN", score: 341, photo: null }], last: [{ tag: "AAA", place: 1, rep: 750 }, { tag: "BBB", place: 1, rep: 750 }] }).fetcher);
    expect(board).toEqual({ left: 3, rows: [{ tag: "IAN", score: 341, photo: null }], last: [{ tag: "AAA", place: 1, rep: 750 }, { tag: "BBB", place: 1, rep: 750 }] });
    // A server without the daily challenges' update is told apart from one that can't be reached.
    const missing = async () => ({ ok: false, status: 404, json: async () => ({ code: "PGRST202" }) });
    expect(await dailyBoard(SERVER, "t-1", "drive", missing)).toBe("setup");
    expect(await dailyBoard(SERVER, "t-1", "drive", answer({}, false).fetcher)).toBeNull();
  });
});

describe("longest drive on the driving ranges", () => {
  it("records where a drive stopped, and reads the board with spots and the range's record", async () => {
    const finished = answer({ ok: true });
    expect(await driveFinish(SERVER, "t-1", 12, 301.6, 4, { x: 150.5, z: 210.25 }, finished.fetcher)).toBe(true);
    expect(finished.calls[0]!.body).toEqual({ p_token: "t-1", p_id: 12, p_score: 302, p_arena: 4, p_x: 150.5, p_z: 210.25 });
    const read = answer({ ok: true, left: 2, rows: [{ tag: "IAN", score: 312, photo: null, x: 148, z: 200 }, { tag: "OLD", score: 290, photo: null, x: null, z: null }], record: { tag: "WR", score: 344, x: 151, z: 170, week: 2950 }, last: [] });
    const board = await driveBoard(SERVER, "t-1", 4, read.fetcher);
    expect(read.calls[0]!.body).toEqual({ p_token: "t-1", p_arena: 4 });
    expect(board).toEqual({ left: 2, rows: [{ tag: "IAN", score: 312, photo: null, spot: { x: 148, z: 200 } }, { tag: "OLD", score: 290, photo: null, spot: null }], record: { tag: "WR", score: 344, spot: { x: 151, z: 170 } }, last: [], older: false });
  });

  it("falls back to the plain daily board and finish on a server without the update", async () => {
    // The new functions 404; the old ones answer.
    const calls: string[] = [];
    const fetcher = async (url: string) => {
      calls.push(url.slice(url.lastIndexOf("/") + 1));
      if (url.endsWith("teejam_drive_board") || url.endsWith("teejam_drive_finish")) return { ok: false, status: 404, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ ok: true, left: 5, rows: [{ tag: "IAN", score: 300, photo: null }], last: [] }) };
    };
    expect(await driveBoard(SERVER, "t-1", 0, fetcher)).toEqual({ left: 5, rows: [{ tag: "IAN", score: 300, photo: null, spot: null }], last: [], record: null, older: true });
    expect(await driveFinish(SERVER, "t-1", 1, 280, 0, { x: 1, z: 2 }, fetcher)).toBe(true);
    expect(calls).toEqual(["teejam_drive_board", "teejam_daily_board", "teejam_drive_finish", "teejam_daily_finish"]);
  });
});

describe("long putt: HORSE with a pot and bets", () => {
  it("starts, finishes, bets, reads the board and claims", async () => {
    const started = answer({ ok: true, id: 7, left: 4, pot: 1100 });
    expect(await puttStart(SERVER, "t-1", started.fetcher)).toEqual({ id: 7, left: 4, pot: 1100 });
    expect(started.calls[0]!.body).toEqual({ p_token: "t-1" });
    const finished = answer({ ok: true });
    expect(await puttFinish(SERVER, "t-1", 7, 501.2, { x: 150, z: 160 }, finished.fetcher)).toBe(true);
    expect(finished.calls[0]!.body).toEqual({ p_token: "t-1", p_id: 7, p_score: 501, p_x: 150, p_z: 160 });
    const bet = answer({ ok: true });
    expect(await puttBet(SERVER, "t-1", "AAA", 300, bet.fetcher)).toBe(true);
    expect(bet.calls[0]!.body).toEqual({ p_token: "t-1", p_tag: "AAA", p_amount: 300 });
    expect(await puttBet(SERVER, "t-1", "AAA", 300, answer({ ok: false, reason: "closed" }).fetcher)).toBe("closed");
    const board = await puttBoard(SERVER, "t-1", answer({ ok: true, left: 4, pot: 2100, rolled: 1100, betsOpen: true, rows: [{ tag: "AAA", score: 501, photo: null, x: 150, z: 160, backing: 300 }], mine: [{ tag: "AAA", amount: 300 }], last: { tag: null, score: null, pot: 1100, rolled: true } }).fetcher);
    expect(board).toEqual({ left: 4, pot: 2100, rolled: 1100, betsOpen: true, rows: [{ tag: "AAA", score: 501, photo: null, spot: { x: 150, z: 160 }, backing: 300 }], mine: [{ tag: "AAA", amount: 300 }], last: { tag: null, score: 0, pot: 1100, rolled: true } });
    expect(await puttClaim(SERVER, "t-1", answer({ ok: true, rep: 1700, lines: [{ why: "LONG PUTT POT", rep: 1200 }, { why: "BET WON", rep: 500 }] }).fetcher)).toEqual({ rep: 1700, lines: [{ why: "LONG PUTT POT", rep: 1200 }, { why: "BET WON", rep: 500 }] });
    const missing = async () => ({ ok: false, status: 404, json: async () => ({}) });
    expect(await puttBoard(SERVER, "t-1", missing)).toBe("setup");
    expect(await puttStart(SERVER, "t-1", missing)).toBe("setup");
  });
});

describe("daily pots and weekly bets on every challenge", () => {
  it("stakes, backs and reads a challenge's wagers", async () => {
    const staked = answer({ ok: true, pot: 500 });
    expect(await wagerStake(SERVER, "t-1", "drive", 300, staked.fetcher)).toEqual({ pot: 500 });
    expect(staked.calls[0]!.body).toEqual({ p_token: "t-1", p_game: "drive", p_amount: 300 });
    expect(await wagerStake(SERVER, "t-1", "pin", 300, answer({ ok: false, reason: "no-rep" }).fetcher)).toBe("no-rep");
    const backed = answer({ ok: true });
    expect(await wagerBack(SERVER, "t-1", "pin", "AAA", 100, backed.fetcher)).toBe(true);
    expect(backed.calls[0]!.body).toEqual({ p_token: "t-1", p_game: "pin", p_tag: "AAA", p_amount: 100 });
    const board = await wagerBoard(SERVER, "t-1", "drive", answer({ ok: true, pot: 500, mine: 300, stakers: 2, leader: { tag: "AAA", best: 301 }, backing: [{ tag: "AAA", amount: 100 }], bets: [{ tag: "AAA", amount: 100 }], betsOpen: true }).fetcher);
    expect(board).toEqual({ pot: 500, mine: 300, stakers: 2, leader: { tag: "AAA", best: 301 }, backing: [{ tag: "AAA", amount: 100 }], bets: [{ tag: "AAA", amount: 100 }], betsOpen: true });
    const missing = async () => ({ ok: false, status: 404, json: async () => ({}) });
    expect(await wagerBoard(SERVER, "t-1", "pin", missing)).toBe("setup");
  });
});

describe("skins tee times", () => {
  it("starts a skins tee time, reads its table and hands in a card", async () => {
    const made = answer({ ok: true, pin: "0427" });
    const spec = { kind: "demo" as const, round: "r" };
    expect(await createTeeTime(SERVER, "t-1", { course: "c", name: "Test", spec, holes: 3, strokes: null, toPar: null, skins: 25 }, made.fetcher)).toEqual({ ok: true, pin: "0427" });
    expect(made.calls[0]!.url).toContain("teejam_game_create_skins");
    expect(made.calls[0]!.body).toEqual({ p_token: "t-1", p_course: "c", p_name: "Test", p_spec: spec, p_holes: 3, p_skins: 25 });
    const plain = answer({ ok: true, pin: "0428" });
    await createTeeTime(SERVER, "t-1", { course: "c", name: "Test", spec, holes: 3, strokes: null, toPar: null }, plain.fetcher);
    expect(plain.calls[0]!.url).toMatch(/teejam_game_create$/);
    const table = { ante: 10, cards: 2, settled: false, holes: [{ hole: 1, tag: null, worth: 20 }, { hole: 2, tag: "AAA", worth: 40 }], players: [{ tag: "AAA", photo: null, card: [4, 3], ante: 20, won: 40, net: 20 }] };
    const opened = await openTeeTime(SERVER, "t-1", "0427", answer({ ok: true, pin: "0427", from: "AAA", course: "c", name: "Test", spec, holes: 2, days_left: 7, played: true, carded: true, skins: table, board: [] }).fetcher);
    expect(opened.ok && opened.tee.skins).toEqual(table);
    expect(opened.ok && opened.tee.carded).toBe(true);
    const stroke = await openTeeTime(SERVER, "t-1", "0428", answer({ ok: true, pin: "0428", from: "AAA", course: "c", name: "Test", spec, holes: 2, days_left: 7, played: false, board: [] }).fetcher);
    expect(stroke.ok && stroke.tee.skins).toBeNull();
    const carded = answer({ ok: true, skins: table });
    expect(await skinsCard(SERVER, "t-1", "0427", [4, 3], carded.fetcher)).toEqual({ ok: true, skins: table });
    expect(carded.calls[0]!.body).toEqual({ p_token: "t-1", p_pin: "0427", p_card: [4, 3] });
    expect(await skinsCard(SERVER, "t-1", "0427", [4, 3], answer({ ok: false, reason: "already" }).fetcher)).toEqual({ ok: false, reason: "already" });
    expect(await skinsClose(SERVER, "t-1", "0427", answer({ ok: false, reason: "not-yours" }).fetcher)).toEqual({ ok: false, reason: "not-yours" });
  });
});

describe("who's online", () => {
  it("pings and lists who else is on, telling a missing update from no server", async () => {
    const pinged = answer({ ok: true });
    expect(await ping(SERVER, "t-1", "IN THE CLUBHOUSE", pinged.fetcher)).toBe(true);
    expect(pinged.calls[0]!.body).toEqual({ p_token: "t-1", p_doing: "IN THE CLUBHOUSE" });
    const listed = await online(SERVER, "t-1", answer({ ok: true, rows: [{ tag: "ABC", photo: null, doing: "PLAYING MANA SPRINGS", ago: 12 }] }).fetcher);
    expect(listed).toEqual([{ tag: "ABC", photo: null, doing: "PLAYING MANA SPRINGS", ago: 12 }]);
    const missing = async () => ({ ok: false, status: 404, json: async () => ({ code: "PGRST202" }) });
    expect(await online(SERVER, "t-1", missing)).toBe("setup");
    expect(await online(SERVER, "t-1", answer({}, false).fetcher)).toBeNull();
  });
});
