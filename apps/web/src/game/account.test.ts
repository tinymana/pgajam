import { describe, expect, it } from "vitest";
import { board, cleanTag, load, myPhoto, postScore, setPhoto, reconcile, save, signIn, validPin, validTag, type Save } from "./account";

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
    expect(await postScore(SERVER, "t-1", "mana-springs", 3, 10, -2, posted.fetcher)).toBe(true);
    expect(posted.calls[0]!.body).toEqual({ p_token: "t-1", p_course: "mana-springs", p_holes: 3, p_strokes: 10, p_to_par: -2 });
    expect(await postScore(SERVER, "t-1", "mana-springs", 3, 10, -2, answer({ ok: false, reason: "too-soon" }).fetcher)).toBe(false);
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
});
