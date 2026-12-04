/**
 * Accounts: a tag and a four-digit PIN, arcade style, kept on the studio's server
 * (supabase/migrations/0001_accounts.sql). The server holds a golfer's rep and wardrobe so they
 * follow the golfer from one device to the next.
 *
 * The game works without any of this: built with VITE_ACCOUNTS=0, or opened with ?accounts=off,
 * there is no PIN screen and everything stays on the device as before. If the server cannot be
 * reached the golfer can carry on, on the device only.
 */
import type { Locker } from "./locker";

export interface Save {
  rep: number;
  repEarned: number;
  locker: Locker | Record<string, never>;
}

/** "setup": the server answered but has no accounts on it (its database setup has not been run). */
export type SignInFailure = "tag" | "pin" | "wrong-pin" | "locked" | "offline" | "setup";
export type SignIn = ({ ok: true; token: string; tag: string; created: boolean } & Save) | { ok: false; reason: SignInFailure; seconds?: number };

export interface Server {
  url: string;
  key: string;
}

/**
 * The studio's accounts server. Both values are public: the key is the project's publishable key,
 * which only lets the game call the three teejam_ functions.
 */
const STUDIO: Server = { url: "https://rtftylvjrycnclwajkwk.supabase.co", key: "sb_publishable_ciPgeTxyBRC6vDzT5E5tAA_b5jGbiXF" };

const env = import.meta.env as Record<string, string | undefined>;
/** The server this build signs in to. VITE_ACCOUNTS=0 builds without accounts; VITE_SUPABASE_URL and VITE_SUPABASE_KEY point it elsewhere. */
export const SERVER: Server | null =
  env["VITE_ACCOUNTS"] === "0" ? null : env["VITE_SUPABASE_URL"] && env["VITE_SUPABASE_KEY"] ? { url: env["VITE_SUPABASE_URL"].replace(/\/$/, ""), key: env["VITE_SUPABASE_KEY"] } : STUDIO;

/** A tag as the server keeps it: capitals and digits. */
export const cleanTag = (tag: string): string => tag.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
export const validTag = (tag: string): boolean => /^[A-Z0-9]{3,12}$/.test(tag);
export const validPin = (pin: string): boolean => /^[0-9]{4}$/.test(pin);

type Fetch = (input: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status?: number; json(): Promise<unknown> }>;
const NOT_SET_UP = "__not_set_up";

async function call(server: Server, name: string, args: Record<string, unknown>, fetcher: Fetch): Promise<Record<string, unknown> | null> {
  try {
    const response = await fetcher(`${server.url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: server.key, Authorization: `Bearer ${server.key}` },
      body: JSON.stringify(args),
    });
    // 404 from the functions' address means the server is there but the functions are not.
    if (!response.ok) return response.status === 404 ? { [NOT_SET_UP]: true } : null;
    const body = await response.json();
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const count = (value: unknown): number => Math.max(0, Math.floor(Number(value)) || 0);
const saveOf = (body: Record<string, unknown>): Save => ({
  rep: count(body["rep"]),
  repEarned: Math.max(count(body["rep_earned"]), count(body["rep"])),
  locker: typeof body["locker"] === "object" && body["locker"] !== null ? (body["locker"] as Locker) : {},
});

const defaultFetch: Fetch = (input, init) => fetch(input, init);

/** Signs in with a tag and PIN; a tag nobody has yet becomes a new account with that PIN. */
export async function signIn(server: Server, tag: string, pin: string, email?: string, fetcher: Fetch = defaultFetch): Promise<SignIn> {
  const name = cleanTag(tag);
  if (!validTag(name)) return { ok: false, reason: "tag" };
  if (!validPin(pin)) return { ok: false, reason: "pin" };
  const body = await call(server, "teejam_sign_in", { p_tag: name, p_pin: pin, p_email: email ?? null }, fetcher);
  if (!body) return { ok: false, reason: "offline" };
  if (body[NOT_SET_UP] === true) return { ok: false, reason: "setup" };
  if (body["ok"] !== true || typeof body["token"] !== "string") {
    const reason = body["reason"];
    const failure: SignInFailure = reason === "tag" || reason === "pin" || reason === "wrong-pin" || reason === "locked" ? reason : "offline";
    return failure === "locked" ? { ok: false, reason: failure, seconds: count(body["seconds"]) } : { ok: false, reason: failure };
  }
  return { ok: true, token: body["token"], tag: String(body["tag"] ?? name), created: body["created"] === true, ...saveOf(body) };
}

/** What the server holds for this session, or null when the session is gone or the server cannot be reached. */
export async function load(server: Server, token: string, fetcher: Fetch = defaultFetch): Promise<Save | null> {
  const body = await call(server, "teejam_load", { p_token: token }, fetcher);
  return body && body["ok"] === true ? saveOf(body) : null;
}

/** Sends the golfer's rep and wardrobe to the server. False when it did not take; the device copy is still the truth then. */
export async function save(server: Server, token: string, data: Save, fetcher: Fetch = defaultFetch): Promise<boolean> {
  return (await saveHeld(server, token, data, fetcher)) !== null;
}

/**
 * Saves, and says what the server kept: it holds rep to what could have been earned since the last
 * save, so it may keep less than was sent. Null when the save did not take; the figures are null
 * from a server that does not say.
 */
export async function saveHeld(server: Server, token: string, data: Save, fetcher: Fetch = defaultFetch): Promise<{ rep: number | null; repEarned: number | null } | null> {
  const body = await call(server, "teejam_save", { p_token: token, p_rep: data.rep, p_rep_earned: Math.max(data.repEarned, data.rep), p_locker: data.locker }, fetcher);
  if (!body || body["ok"] !== true) return null;
  const rep = body["rep"];
  const earned = body["rep_earned"];
  return { rep: typeof rep === "number" ? rep : null, repEarned: typeof earned === "number" ? earned : null };
}

export interface BoardRow {
  tag: string;
  toPar: number;
  strokes: number;
  /** The golfer's profile picture (a small JPEG data URL), if they have set one. */
  photo: string | null;
}

/** Only a small JPEG data URL is accepted as a picture, whoever sent it. */
const pictureOf = (value: unknown): string | null => (typeof value === "string" && value.length <= 60000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value) ? value : null);

/** Sets (or with null clears) the signed-in golfer's profile picture on the server. */
export async function setPhoto(server: Server, token: string, photo: string | null, fetcher: Fetch = defaultFetch): Promise<boolean> {
  if (photo !== null && pictureOf(photo) === null) return false;
  const body = await call(server, "teejam_set_photo", { p_token: token, p_photo: photo }, fetcher);
  return body !== null && body["ok"] === true;
}

/** The signed-in golfer's own picture as the server has it, or null. */
export async function myPhoto(server: Server, token: string, fetcher: Fetch = defaultFetch): Promise<string | null> {
  const body = await call(server, "teejam_my_photo", { p_token: token }, fetcher);
  return body && body["ok"] === true ? pictureOf(body["photo"]) : null;
}

/** Records a finished round on the course's board. False when it did not take (not signed in, no server, refused). */
/**
 * A round is starting: the server hands back a ticket its score must be posted with (it takes a score
 * only for a ticket at least 20 seconds a hole old, and only once). Null when there is none to be had.
 */
export async function roundStart(server: Server, token: string, course: string, holes: number, fetcher: Fetch = defaultFetch): Promise<number | null> {
  const body = await call(server, "teejam_round_start", { p_token: token, p_course: course, p_holes: holes }, fetcher);
  const ticket = body?.["ticket"];
  return body?.["ok"] === true && typeof ticket === "number" ? ticket : null;
}

export async function postScore(server: Server, token: string, course: string, holes: number, strokes: number, toPar: number, ticket: number | null = null, fetcher: Fetch = defaultFetch): Promise<boolean> {
  // No ticket (a server from before tickets) means the call the older server knows.
  const args = { p_token: token, p_course: course, p_holes: holes, p_strokes: strokes, p_to_par: toPar, ...(ticket === null ? {} : { p_ticket: ticket }) };
  const body = await call(server, "teejam_post_score", args, fetcher);
  return body !== null && body["ok"] === true;
}

/** A course's board, best first: each golfer's best round, of all time or since Monday. Null when it cannot be had. */
export async function board(server: Server, course: string, week: boolean, fetcher: Fetch = defaultFetch): Promise<BoardRow[] | null> {
  const body = await call(server, "teejam_board", { p_course: course, p_week: week, p_limit: 10 }, fetcher);
  const rows = body?.["rows"];
  if (!body || body["ok"] !== true || !Array.isArray(rows)) return null;
  return rows
    .filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null)
    .map((row) => ({ tag: String(row["tag"] ?? "???").slice(0, 12), toPar: Math.round(Number(row["to_par"])) || 0, strokes: count(row["strokes"]), photo: pictureOf(row["photo"]) }));
}

/** Picks a saved session back up. "gone": the server no longer knows it (signed out elsewhere, PIN changed). */
export async function resume(server: Server, token: string, fetcher: Fetch = defaultFetch): Promise<{ state: "ok"; save: Save } | { state: "gone" } | { state: "offline" }> {
  const body = await call(server, "teejam_load", { p_token: token }, fetcher);
  if (!body || body[NOT_SET_UP] === true) return { state: "offline" };
  return body["ok"] === true ? { state: "ok", save: saveOf(body) } : { state: "gone" };
}

/** Sends career stats and heat to the server. */
export async function saveProfile(server: Server, token: string, career: unknown, momentum: unknown, fetcher: Fetch = defaultFetch): Promise<boolean> {
  const body = await call(server, "teejam_save_profile", { p_token: token, p_career: career, p_momentum: momentum }, fetcher);
  return body !== null && body["ok"] === true;
}

/** Career stats and heat as the server has them: each null when never saved, the whole null when it cannot be had. */
export async function profile(server: Server, token: string, fetcher: Fetch = defaultFetch): Promise<{ career: unknown; momentum: unknown } | null> {
  const body = await call(server, "teejam_profile", { p_token: token }, fetcher);
  return body && body["ok"] === true ? { career: body["career"] ?? null, momentum: body["momentum"] ?? null } : null;
}

export type PinChange = "ok" | "wrong-pin" | "locked" | "pin" | "session" | "offline";

/** Changes the signed-in golfer's PIN; the old one is asked for again. */
export async function changePin(server: Server, token: string, oldPin: string, newPin: string, fetcher: Fetch = defaultFetch): Promise<PinChange> {
  if (!validPin(newPin)) return "pin";
  const body = await call(server, "teejam_change_pin", { p_token: token, p_old_pin: oldPin, p_new_pin: newPin }, fetcher);
  if (!body || body[NOT_SET_UP] === true) return "offline";
  if (body["ok"] === true) return "ok";
  const reason = body["reason"];
  return reason === "wrong-pin" || reason === "locked" || reason === "pin" || reason === "session" ? reason : "offline";
}

// --- The weekly closest to the pin ---

export interface PinRow {
  tag: string;
  /** Centimetres from the hole. */
  cm: number;
  photo: string | null;
}

export interface PinBoard {
  rows: PinRow[];
  /** Tries the signed-in golfer has left today. */
  left: number;
  /** Last week's winner, if anyone found the green. */
  last: { tag: string; cm: number } | null;
}

/** A distance from the hole as golfers say it. */
export function feetInches(cm: number): string {
  const inches = Math.round(cm / 2.54);
  if (inches <= 0) return "IN THE HOLE";
  return inches < 12 ? `${inches} IN` : `${Math.floor(inches / 12)} FT ${inches % 12} IN`;
}

/** Spends one of today's tries. `left`: tries remaining after this one. Null when the server cannot be reached. */
export async function pinStart(server: Server, token: string, fetcher: Fetch = defaultFetch): Promise<{ ok: boolean; left: number } | null> {
  const body = await call(server, "teejam_ctp_start", { p_token: token }, fetcher);
  if (!body || body[NOT_SET_UP] === true) return null;
  return { ok: body["ok"] === true, left: count(body["left"]) };
}

/** Records where the try finished: centimetres from the hole, or null for a missed green. */
export async function pinFinish(server: Server, token: string, cm: number | null, fetcher: Fetch = defaultFetch): Promise<boolean> {
  const body = await call(server, "teejam_ctp_finish", { p_token: token, p_cm: cm === null ? null : Math.round(cm) }, fetcher);
  return body !== null && body["ok"] === true;
}

/** This week's board. `token` may be null when nobody is signed in. Null when it cannot be had. */
export async function pinBoard(server: Server, token: string | null, fetcher: Fetch = defaultFetch): Promise<PinBoard | null> {
  const body = await call(server, "teejam_ctp_board", { p_token: token }, fetcher);
  const rows = body?.["rows"];
  if (!body || body["ok"] !== true || !Array.isArray(rows)) return null;
  const last = body["last"];
  return {
    rows: rows.filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null).map((row) => ({ tag: String(row["tag"] ?? "???").slice(0, 12), cm: count(row["cm"]), photo: pictureOf(row["photo"]) })),
    left: count(body["left"]),
    last: typeof last === "object" && last !== null ? { tag: String((last as Record<string, unknown>)["tag"] ?? "???").slice(0, 12), cm: count((last as Record<string, unknown>)["cm"]) } : null,
  };
}

/** Collects any closest-to-the-pin winnings: the rep to add to the golfer's balance (0 when there is none). */
export async function pinClaim(server: Server, token: string, fetcher: Fetch = defaultFetch): Promise<number> {
  const body = await call(server, "teejam_ctp_claim", { p_token: token }, fetcher);
  return body && body["ok"] === true ? Math.min(100000, count(body["rep"])) : 0;
}

// --- Daily challenges: Longest Drive and Long Putt (closest to the pin is above) ---

export type DailyKind = "drive" | "putt";

export interface DailyBoard {
  /** This week, each golfer's best, best first. */
  rows: { tag: string; score: number; photo: string | null }[];
  /** Tries the signed-in golfer has left today at this challenge. */
  left: number;
  /** Last week's paid places: 1,000 / 500 / 250, shared on ties. */
  last: { tag: string; place: number; rep: number }[];
}

/** Spends a try at a daily challenge. Null when it cannot be had (no tries left, offline, signed out). */
export async function dailyStart(server: Server, token: string, kind: DailyKind, fetcher: Fetch = defaultFetch): Promise<{ id: number; left: number } | null> {
  const body = await call(server, "teejam_daily_start", { p_token: token, p_kind: kind }, fetcher);
  const id = body?.["id"];
  return body?.["ok"] === true && typeof id === "number" ? { id, left: count(body["left"]) } : null;
}

/** Records a finished try's score. */
export async function dailyFinish(server: Server, token: string, id: number, score: number, fetcher: Fetch = defaultFetch): Promise<boolean> {
  const body = await call(server, "teejam_daily_finish", { p_token: token, p_id: id, p_score: Math.max(0, Math.round(score)) }, fetcher);
  return body !== null && body["ok"] === true;
}

/**
 * A daily challenge's board this week. Null when it cannot be had; "setup" when the server is
 * there but has not had the daily challenges' update (0008_daily_challenges.sql) run on it.
 */
export async function dailyBoard(server: Server, token: string | null, kind: DailyKind, fetcher: Fetch = defaultFetch): Promise<DailyBoard | "setup" | null> {
  const body = await call(server, "teejam_daily_board", { p_token: token, p_kind: kind }, fetcher);
  if (body?.[NOT_SET_UP] === true) return "setup";
  const rows = body?.["rows"];
  if (!body || body["ok"] !== true || !Array.isArray(rows)) return null;
  const records = (list: unknown): Record<string, unknown>[] => (Array.isArray(list) ? list.filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null) : []);
  return {
    rows: records(rows).map((row) => ({ tag: String(row["tag"] ?? "???").slice(0, 12), score: count(row["score"]), photo: pictureOf(row["photo"]) })),
    left: count(body["left"]),
    last: records(body["last"]).map((row) => ({ tag: String(row["tag"] ?? "???").slice(0, 12), place: count(row["place"]), rep: count(row["rep"]) })),
  };
}

// --- Longest Drive on the driving ranges (0011_driving_ranges.sql) ---

/** Where a drive stopped on its range, metres. */
export interface DriveSpot {
  x: number;
  z: number;
}

/** This week's Longest Drive board: each golfer's best with where it stopped, and the range's all-time record. */
export interface DriveBoard extends DailyBoard {
  rows: (DailyBoard["rows"][number] & { spot: DriveSpot | null })[];
  /** The longest drive ever hit on this range (any week), or null if none yet. */
  record: { tag: string; score: number; spot: DriveSpot | null } | null;
  /** True while the server lacks the driving ranges' update: no spots or records, tries still count. */
  older: boolean;
}

const spotOf = (row: Record<string, unknown>): DriveSpot | null => {
  const x = row["x"];
  const z = row["z"];
  return typeof x === "number" && typeof z === "number" && Number.isFinite(x) && Number.isFinite(z) ? { x, z } : null;
};

/** Records a finished Longest Drive with its range and where it stopped (on an older server, just the score). */
export async function driveFinish(server: Server, token: string, id: number, score: number, arena: number, spot: DriveSpot, fetcher: Fetch = defaultFetch): Promise<boolean> {
  const body = await call(server, "teejam_drive_finish", { p_token: token, p_id: id, p_score: Math.max(0, Math.round(score)), p_arena: arena, p_x: spot.x, p_z: spot.z }, fetcher);
  if (body?.[NOT_SET_UP] === true) return dailyFinish(server, token, id, score, fetcher);
  return body !== null && body["ok"] === true;
}

/** This week's Longest Drive board on a range. Null when it cannot be had; "setup" when the server has no daily challenges at all. */
export async function driveBoard(server: Server, token: string | null, arena: number, fetcher: Fetch = defaultFetch): Promise<DriveBoard | "setup" | null> {
  const body = await call(server, "teejam_drive_board", { p_token: token, p_arena: arena }, fetcher);
  if (body?.[NOT_SET_UP] === true) {
    // The server has not had 0011 yet: the plain board, without spots or a record.
    const plain = await dailyBoard(server, token, "drive", fetcher);
    if (!plain || plain === "setup") return plain;
    return { ...plain, rows: plain.rows.map((row) => ({ ...row, spot: null })), record: null, older: true };
  }
  const rows = body?.["rows"];
  if (!body || body["ok"] !== true || !Array.isArray(rows)) return null;
  const records = (list: unknown): Record<string, unknown>[] => (Array.isArray(list) ? list.filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null) : []);
  const record = typeof body["record"] === "object" && body["record"] !== null ? (body["record"] as Record<string, unknown>) : null;
  return {
    rows: records(rows).map((row) => ({ tag: String(row["tag"] ?? "???").slice(0, 12), score: count(row["score"]), photo: pictureOf(row["photo"]), spot: spotOf(row) })),
    left: count(body["left"]),
    last: records(body["last"]).map((row) => ({ tag: String(row["tag"] ?? "???").slice(0, 12), place: count(row["place"]), rep: count(row["rep"]) })),
    record: record ? { tag: String(record["tag"] ?? "???").slice(0, 12), score: count(record["score"]), spot: spotOf(record) } : null,
    older: false,
  };
}

// --- Long Putt: HORSE on a giant green, with a pot and side bets (0012_putt_horse.sql) ---

/** This week's Long Putt. Scores are tenths of a foot holed (0 a miss). */
export interface PuttBoard {
  rows: { tag: string; score: number; photo: string | null; spot: DriveSpot | null; backing: number }[];
  left: number;
  /** What the winner will take: the house's 1,000, every entry, and anything rolled over. */
  pot: number;
  /** How much of the pot rolled over from last week (nobody holed a putt). */
  rolled: number;
  betsOpen: boolean;
  /** The signed-in golfer's bets this week. */
  mine: { tag: string; amount: number }[];
  /** Last week: who won and what, or that it rolled over. */
  last: { tag: string | null; score: number; pot: number; rolled: boolean } | null;
}

/** Starts a counted Long Putt (its 100 rep entry goes in the pot). Null when it cannot be had; "setup" without 0012. */
export async function puttStart(server: Server, token: string, fetcher: Fetch = defaultFetch): Promise<{ id: number; left: number; pot: number } | "setup" | null> {
  const body = await call(server, "teejam_putt_start", { p_token: token }, fetcher);
  if (body?.[NOT_SET_UP] === true) return "setup";
  const id = body?.["id"];
  return body?.["ok"] === true && typeof id === "number" ? { id, left: count(body["left"]), pot: count(body["pot"]) } : null;
}

/** Records a finished Long Putt: tenths of a foot if holed, 0 if not, and where it was putted from. */
export async function puttFinish(server: Server, token: string, id: number, score: number, spot: DriveSpot, fetcher: Fetch = defaultFetch): Promise<boolean> {
  const body = await call(server, "teejam_putt_finish", { p_token: token, p_id: id, p_score: Math.max(0, Math.round(score)), p_x: spot.x, p_z: spot.z }, fetcher);
  return body !== null && body["ok"] === true;
}

/** Backs a golfer on this week's board. The reason when it is refused: "closed", "no-rep", "not-on-board", or "offline". */
export async function puttBet(server: Server, token: string, tag: string, amount: number, fetcher: Fetch = defaultFetch): Promise<true | string> {
  const body = await call(server, "teejam_putt_bet", { p_token: token, p_tag: tag, p_amount: Math.round(amount) }, fetcher);
  if (body?.["ok"] === true) return true;
  return typeof body?.["reason"] === "string" ? body["reason"] : "offline";
}

/** This week's Long Putt board. Null when it cannot be had; "setup" when the server lacks 0012. */
export async function puttBoard(server: Server, token: string | null, fetcher: Fetch = defaultFetch): Promise<PuttBoard | "setup" | null> {
  const body = await call(server, "teejam_putt_board", { p_token: token }, fetcher);
  if (body?.[NOT_SET_UP] === true) return "setup";
  const rows = body?.["rows"];
  if (!body || body["ok"] !== true || !Array.isArray(rows)) return null;
  const records = (list: unknown): Record<string, unknown>[] => (Array.isArray(list) ? list.filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null) : []);
  const last = typeof body["last"] === "object" && body["last"] !== null ? (body["last"] as Record<string, unknown>) : null;
  return {
    rows: records(rows).map((row) => ({ tag: String(row["tag"] ?? "???").slice(0, 12), score: count(row["score"]), photo: pictureOf(row["photo"]), spot: spotOf(row), backing: count(row["backing"]) })),
    left: count(body["left"]),
    pot: count(body["pot"]),
    rolled: count(body["rolled"]),
    betsOpen: body["betsOpen"] === true,
    mine: records(body["mine"]).map((row) => ({ tag: String(row["tag"] ?? "???").slice(0, 12), amount: count(row["amount"]) })),
    last: last ? { tag: typeof last["tag"] === "string" ? last["tag"].slice(0, 12) : null, score: count(last["score"]), pot: count(last["pot"]), rolled: last["rolled"] === true } : null,
  };
}

/** Collects Long Putt winnings (pot, bets won, bets refunded): the rep, and why. */
export async function puttClaim(server: Server, token: string, fetcher: Fetch = defaultFetch): Promise<{ rep: number; lines: { why: string; rep: number }[] }> {
  const body = await call(server, "teejam_putt_claim", { p_token: token }, fetcher);
  if (!body || body["ok"] !== true) return { rep: 0, lines: [] };
  const lines = Array.isArray(body["lines"]) ? body["lines"].filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null) : [];
  return { rep: count(body["rep"]), lines: lines.map((row) => ({ why: String(row["why"] ?? "").slice(0, 60), rep: count(row["rep"]) })) };
}

// --- Daily pots and weekly backing bets on every challenge (0013_daily_pots.sql) ---

export type WagerGame = "pin" | "drive" | "putt";

/** A challenge's wagers: today's pot, and this week's backing. */
export interface WagerBoard {
  /** Today's pot: rep staked on today's attempts. */
  pot: number;
  /** What the signed-in golfer has staked today. */
  mine: number;
  stakers: number;
  /** The best of today among those who staked (centimetres from the hole for Closest to the Pin). */
  leader: { tag: string; best: number } | null;
  /** How much rides on each golfer this week. */
  backing: { tag: string; amount: number }[];
  /** The signed-in golfer's bets this week. */
  bets: { tag: string; amount: number }[];
  betsOpen: boolean;
}

/** Stakes rep on today's attempt at a challenge. The pot after it, or the reason it was refused. */
export async function wagerStake(server: Server, token: string, game: WagerGame, amount: number, fetcher: Fetch = defaultFetch): Promise<{ pot: number } | string> {
  const body = await call(server, "teejam_wager_stake", { p_token: token, p_game: game, p_amount: Math.round(amount) }, fetcher);
  if (body?.[NOT_SET_UP] === true) return "setup";
  if (body?.["ok"] === true) return { pot: count(body["pot"]) };
  return typeof body?.["reason"] === "string" ? body["reason"] : "offline";
}

/** Backs a golfer to win this week's challenge. True, or the reason it was refused. */
export async function wagerBack(server: Server, token: string, game: WagerGame, tag: string, amount: number, fetcher: Fetch = defaultFetch): Promise<true | string> {
  const body = await call(server, "teejam_wager_back", { p_token: token, p_game: game, p_tag: tag, p_amount: Math.round(amount) }, fetcher);
  if (body?.[NOT_SET_UP] === true) return game === "putt" ? puttBet(server, token, tag, amount, fetcher) : "setup";
  if (body?.["ok"] === true) return true;
  return typeof body?.["reason"] === "string" ? body["reason"] : "offline";
}

/** A challenge's wagers. Null when it cannot be had; "setup" when the server lacks 0013. */
export async function wagerBoard(server: Server, token: string | null, game: WagerGame, fetcher: Fetch = defaultFetch): Promise<WagerBoard | "setup" | null> {
  const body = await call(server, "teejam_wager_board", { p_token: token, p_game: game }, fetcher);
  if (body?.[NOT_SET_UP] === true) return "setup";
  if (!body || body["ok"] !== true) return null;
  const records = (list: unknown): Record<string, unknown>[] => (Array.isArray(list) ? list.filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null) : []);
  const leader = typeof body["leader"] === "object" && body["leader"] !== null ? (body["leader"] as Record<string, unknown>) : null;
  const amounts = (list: unknown) => records(list).map((row) => ({ tag: String(row["tag"] ?? "???").slice(0, 12), amount: count(row["amount"]) }));
  return {
    pot: count(body["pot"]),
    mine: count(body["mine"]),
    stakers: count(body["stakers"]),
    leader: leader ? { tag: String(leader["tag"] ?? "???").slice(0, 12), best: count(leader["best"]) } : null,
    backing: amounts(body["backing"]),
    bets: amounts(body["bets"]),
    betsOpen: body["betsOpen"] === true,
  };
}

// --- Challenges: one golfer dares another to beat their round on the same course and holes ---

/** How to build a challenge's course again. */
/**
 * A course a challenge is played on. `round` is the seed of the round that set the score: the one
 * answering it plays with the same wind on every hole and the same luck from bad lies.
 * Challenges sent before it existed have none, and play with wind of their own.
 */
export type CourseSpec = ({ kind: "demo" } | { kind: "gen"; seed: string; biome: string; loops: number[]; version: string }) & { round?: string };

export interface Challenge {
  id: number;
  from: string;
  to: string;
  /** True when the signed-in golfer sent it. */
  sent: boolean;
  /** Not yet answered. */
  open: boolean;
  course: string;
  name: string;
  /** Null when the server's copy cannot be read; such a challenge cannot be played. */
  spec: CourseSpec | null;
  holes: number;
  fromStrokes: number;
  fromToPar: number;
  toStrokes: number | null;
  toToPar: number | null;
}

/** A round as a challenge carries it. */
export interface RoundToBeat {
  course: string;
  name: string;
  spec: CourseSpec;
  holes: number;
  strokes: number;
  toPar: number;
}

export type ChallengeFailure = "session" | "no-such-tag" | "yourself" | "bad-score" | "too-many" | "offline";

const specOf = (value: unknown): CourseSpec | null => {
  if (typeof value !== "object" || value === null) return null;
  const spec = value as Record<string, unknown>;
  const round = typeof spec["round"] === "string" && spec["round"].length <= 80 ? { round: spec["round"] } : {};
  if (spec["kind"] === "demo") return { kind: "demo", ...round };
  const loops = spec["loops"];
  if (spec["kind"] !== "gen" || typeof spec["seed"] !== "string" || typeof spec["biome"] !== "string" || !Array.isArray(loops)) return null;
  const clean = loops.filter((loop): loop is number => loop === 0 || loop === 1 || loop === 2);
  if (clean.length === 0 || clean.length !== loops.length || spec["seed"].length > 40) return null;
  return { kind: "gen", seed: spec["seed"], biome: spec["biome"], loops: clean, version: String(spec["version"] ?? ""), ...round };
};

/** Dares the golfer with that tag to beat a round. */
export async function sendChallenge(server: Server, token: string, toTag: string, round: RoundToBeat, fetcher: Fetch = defaultFetch): Promise<{ ok: true } | { ok: false; reason: ChallengeFailure }> {
  const body = await call(server, "teejam_challenge", { p_token: token, p_to_tag: cleanTag(toTag), p_course: round.course, p_name: round.name.slice(0, 60), p_spec: round.spec, p_holes: round.holes, p_strokes: round.strokes, p_to_par: round.toPar }, fetcher);
  if (!body || body[NOT_SET_UP] === true) return { ok: false, reason: "offline" };
  if (body["ok"] === true) return { ok: true };
  const reason = body["reason"];
  return { ok: false, reason: reason === "session" || reason === "no-such-tag" || reason === "yourself" || reason === "bad-score" || reason === "too-many" ? reason : "offline" };
}

/** The signed-in golfer's challenges, sent and received, newest first. Null when they cannot be had. */
export async function challenges(server: Server, token: string, fetcher: Fetch = defaultFetch): Promise<Challenge[] | null> {
  const body = await call(server, "teejam_challenges", { p_token: token }, fetcher);
  const rows = body?.["rows"];
  if (!body || body["ok"] !== true || !Array.isArray(rows)) return null;
  const score = (value: unknown): number | null => (value === null || value === undefined ? null : Math.round(Number(value)) || 0);
  return rows
    .filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null)
    .map((row) => ({
      id: count(row["id"]),
      from: String(row["from"] ?? "???").slice(0, 12),
      to: String(row["to"] ?? "???").slice(0, 12),
      sent: row["sent"] === true,
      open: row["open"] === true,
      course: String(row["course"] ?? ""),
      name: String(row["name"] ?? "").slice(0, 60),
      spec: specOf(row["spec"]),
      holes: count(row["holes"]),
      fromStrokes: count(row["from_strokes"]),
      fromToPar: score(row["from_to_par"]) ?? 0,
      toStrokes: score(row["to_strokes"]),
      toToPar: score(row["to_to_par"]),
    }));
}

/** Answers a challenge with the round just played. */
export async function answerChallenge(server: Server, token: string, id: number, strokes: number, toPar: number, fetcher: Fetch = defaultFetch): Promise<boolean> {
  const body = await call(server, "teejam_answer", { p_token: token, p_id: id, p_strokes: strokes, p_to_par: toPar }, fetcher);
  return body !== null && body["ok"] === true;
}

/** How a finished challenge came out for the signed-in golfer, or null while it is open. Fewer strokes wins. */
export function outcome(challenge: Challenge): "won" | "lost" | "tied" | null {
  if (challenge.open || challenge.toStrokes === null) return null;
  const mine = challenge.sent ? challenge.fromStrokes : challenge.toStrokes;
  const theirs = challenge.sent ? challenge.toStrokes : challenge.fromStrokes;
  return mine < theirs ? "won" : mine > theirs ? "lost" : "tied";
}

/**
 * Which copy to keep when a golfer signs in. `owner` is the tag the progress on this device
 * belongs to, or null when it was made before anyone signed in here.
 *
 * - Progress nobody has claimed goes to the first golfer to sign in: a new account takes it, and an
 *   existing one keeps whichever copy has earned more rep over its life.
 * - A golfer's own device and their server copy: the one with more lifetime rep wins (the device
 *   can be ahead after playing offline).
 * - Someone else's progress on this device is never handed over: the golfer gets their server copy.
 * A copy is always kept whole (rep, wardrobe and all), so a purchase is never half kept.
 */
export function reconcile(device: Save, server: Save, created: boolean, owner: string | null, tag: string): { keep: "device" | "server"; save: Save } {
  if (owner !== null && owner !== tag) return { keep: "server", save: server };
  if ((created && owner === null) || device.repEarned > server.repEarned) return { keep: "device", save: device };
  return { keep: "server", save: server };
}

// --- Who's online ------------------------------------------------------------------

/** Someone signed in and playing in the last three minutes. */
export interface OnlineGolfer {
  tag: string;
  photo: string | null;
  /** What they are up to, e.g. "IN THE CLUBHOUSE"; empty when not said. */
  doing: string;
  /** Seconds since they were last seen. */
  ago: number;
}

/** I'm here: marks the signed-in golfer as online, doing `doing`. */
export async function ping(server: Server, token: string, doing: string, fetcher: Fetch = defaultFetch): Promise<boolean> {
  const body = await call(server, "teejam_ping", { p_token: token, p_doing: doing.slice(0, 40) }, fetcher);
  return body !== null && body["ok"] === true;
}

/**
 * Who else is online. Null when it cannot be had; "setup" when the server is there but has not
 * had its who's-online update (0009_whos_online.sql) run.
 */
export async function online(server: Server, token: string, fetcher: Fetch = defaultFetch): Promise<OnlineGolfer[] | "setup" | null> {
  const body = await call(server, "teejam_online", { p_token: token }, fetcher);
  if (body?.[NOT_SET_UP] === true) return "setup";
  const rows = body?.["rows"];
  if (!body || body["ok"] !== true || !Array.isArray(rows)) return null;
  return rows
    .filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null)
    .map((row) => ({ tag: String(row["tag"] ?? "???").slice(0, 12), photo: pictureOf(row["photo"]), doing: String(row["doing"] ?? "").slice(0, 40), ago: count(row["ago"]) }));
}

// --- Tee times: start one on a course, send its 4-digit code to friends, everyone plays it ---

export interface TeeTimeRow {
  tag: string;
  photo: string | null;
  strokes: number;
  toPar: number;
}

/** A tee time: the course to build, who started it, and its board so far (best first). */
export interface TeeTime {
  pin: string;
  from: string;
  course: string;
  name: string;
  spec: CourseSpec;
  holes: number;
  daysLeft: number;
  /** The signed-in golfer has a round on its board. */
  played: boolean;
  board: TeeTimeRow[];
  /** Skins (0014): null when the tee time is stroke play. */
  skins: Skins | null;
  /** The signed-in golfer has a skins card in. */
  carded: boolean;
}

/** A skins tee time's table: who took each hole, and each golfer's ante, winnings and net. */
export interface Skins {
  /** Rep a hole. */
  ante: number;
  cards: number;
  settled: boolean;
  /** Each hole: who took it (null when carried) and what it was worth. */
  holes: { hole: number; tag: string | null; worth: number }[];
  players: { tag: string; photo: string | null; card: number[]; ante: number; won: number; net: number }[];
}

const skinsOf = (value: unknown): Skins | null => {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const list = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null) : []);
  const ante = count(v["ante"]);
  if (ante <= 0) return null;
  return {
    ante,
    cards: count(v["cards"]),
    settled: v["settled"] === true,
    holes: list(v["holes"]).map((h) => ({ hole: count(h["hole"]), tag: typeof h["tag"] === "string" ? h["tag"].slice(0, 12) : null, worth: count(h["worth"]) })),
    players: list(v["players"]).map((p) => ({
      tag: String(p["tag"] ?? "???").slice(0, 12),
      photo: typeof p["photo"] === "string" ? p["photo"] : null,
      card: Array.isArray(p["card"]) ? p["card"].map((n) => count(n)) : [],
      ante: count(p["ante"]),
      won: count(p["won"]),
      net: Math.round(Number(p["net"])) || 0,
    })),
  };
};

export type SkinsFailure = "session" | "no-such-pin" | "not-skins" | "settled" | "already" | "bad-score" | "no-rep" | "not-yours" | "setup" | "offline";
const skinsFailure = (body: Record<string, unknown> | null): SkinsFailure => {
  if (!body) return "offline";
  if (body[NOT_SET_UP] === true) return "setup";
  const reason = body["reason"];
  return reason === "session" || reason === "no-such-pin" || reason === "not-skins" || reason === "settled" || reason === "already" || reason === "bad-score" || reason === "no-rep" || reason === "not-yours" ? reason : "offline";
};

/** Hands in a skins card: the strokes on each hole of the golfer's first round there (posted to the board first). */
export async function skinsCard(server: Server, token: string, pin: string, card: number[], fetcher: Fetch = defaultFetch): Promise<{ ok: true; skins: Skins | null } | { ok: false; reason: SkinsFailure }> {
  const body = await call(server, "teejam_skins_card", { p_token: token, p_pin: pin, p_card: card }, fetcher);
  if (body && body["ok"] === true) return { ok: true, skins: skinsOf(body["skins"]) };
  return { ok: false, reason: skinsFailure(body) };
}

/** The tee time's starter pays its skins out now. */
export async function skinsClose(server: Server, token: string, pin: string, fetcher: Fetch = defaultFetch): Promise<{ ok: true; skins: Skins | null } | { ok: false; reason: SkinsFailure }> {
  const body = await call(server, "teejam_skins_close", { p_token: token, p_pin: pin }, fetcher);
  if (body && body["ok"] === true) return { ok: true, skins: skinsOf(body["skins"]) };
  return { ok: false, reason: skinsFailure(body) };
}

/** A tee time as the signed-in golfer's list shows it. */
export interface TeeTimeSummary {
  pin: string;
  from: string;
  name: string;
  holes: number;
  daysLeft: number;
  of: number;
  /** Null where the golfer hasn't played it. */
  place: number | null;
  mineToPar: number | null;
  bestTag: string | null;
  bestToPar: number | null;
}

export type TeeTimeFailure = "session" | "no-such-pin" | "bad-score" | "too-many" | "full" | "setup" | "offline";

const teeRows = (value: unknown): TeeTimeRow[] =>
  Array.isArray(value)
    ? value
        .filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null)
        .map((row) => ({ tag: String(row["tag"] ?? "???").slice(0, 12), photo: typeof row["photo"] === "string" ? row["photo"] : null, strokes: count(row["strokes"]), toPar: Math.round(Number(row["to_par"])) || 0 }))
    : [];

const teeFailure = (body: Record<string, unknown> | null): TeeTimeFailure => {
  if (!body) return "offline";
  if (body[NOT_SET_UP] === true) return "setup";
  const reason = body["reason"];
  return reason === "session" || reason === "no-such-pin" || reason === "bad-score" || reason === "too-many" || reason === "full" ? reason : "offline";
};

/** Starts a tee time on a course, with a round already played on it or (strokes null) none. */
export async function createTeeTime(server: Server, token: string, round: { course: string; name: string; spec: CourseSpec; holes: number; strokes: number | null; toPar: number | null; skins?: number }, fetcher: Fetch = defaultFetch): Promise<{ ok: true; pin: string } | { ok: false; reason: TeeTimeFailure }> {
  const skins = round.skins ?? 0;
  const body =
    skins > 0
      ? await call(server, "teejam_game_create_skins", { p_token: token, p_course: round.course, p_name: round.name.slice(0, 60), p_spec: round.spec, p_holes: round.holes, p_skins: skins }, fetcher)
      : await call(server, "teejam_game_create", { p_token: token, p_course: round.course, p_name: round.name.slice(0, 60), p_spec: round.spec, p_holes: round.holes, p_strokes: round.strokes, p_to_par: round.toPar }, fetcher);
  if (body && body["ok"] === true && typeof body["pin"] === "string") return { ok: true, pin: body["pin"] };
  return { ok: false, reason: teeFailure(body) };
}

/** Looks a tee time up by its code. */
export async function openTeeTime(server: Server, token: string, pin: string, fetcher: Fetch = defaultFetch): Promise<{ ok: true; tee: TeeTime } | { ok: false; reason: TeeTimeFailure }> {
  const body = await call(server, "teejam_game_open", { p_token: token, p_pin: pin }, fetcher);
  if (!body || body["ok"] !== true) return { ok: false, reason: teeFailure(body) };
  const spec = specOf(body["spec"]);
  if (!spec) return { ok: false, reason: "no-such-pin" };
  return {
    ok: true,
    tee: {
      pin: String(body["pin"] ?? pin),
      from: String(body["from"] ?? "???").slice(0, 12),
      course: String(body["course"] ?? ""),
      name: String(body["name"] ?? "").slice(0, 60),
      spec,
      holes: count(body["holes"]),
      daysLeft: count(body["days_left"]),
      played: body["played"] === true,
      board: teeRows(body["board"]),
      skins: skinsOf(body["skins"]),
      carded: body["carded"] === true,
    },
  };
}

/** Puts a round on a tee time's board (a golfer's best round there counts). */
export async function scoreTeeTime(server: Server, token: string, pin: string, strokes: number, toPar: number, fetcher: Fetch = defaultFetch): Promise<{ ok: true; place: number; of: number; board: TeeTimeRow[] } | { ok: false; reason: TeeTimeFailure }> {
  const body = await call(server, "teejam_game_score", { p_token: token, p_pin: pin, p_strokes: strokes, p_to_par: toPar }, fetcher);
  if (!body || body["ok"] !== true) return { ok: false, reason: teeFailure(body) };
  return { ok: true, place: count(body["place"]), of: count(body["of"]), board: teeRows(body["board"]) };
}

/** The signed-in golfer's tee times this week. Null when they can't be had; "setup" before 0010 is run. */
export async function myTeeTimes(server: Server, token: string, fetcher: Fetch = defaultFetch): Promise<TeeTimeSummary[] | "setup" | null> {
  const body = await call(server, "teejam_games", { p_token: token }, fetcher);
  if (body?.[NOT_SET_UP] === true) return "setup";
  const rows = body?.["rows"];
  if (!body || body["ok"] !== true || !Array.isArray(rows)) return null;
  const maybe = (value: unknown): number | null => (value === null || value === undefined ? null : Math.round(Number(value)) || 0);
  return rows
    .filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null)
    .map((row) => ({
      pin: String(row["pin"] ?? ""),
      from: String(row["from"] ?? "???").slice(0, 12),
      name: String(row["name"] ?? "").slice(0, 60),
      holes: count(row["holes"]),
      daysLeft: count(row["days_left"]),
      of: count(row["of"]),
      place: maybe(row["place"]),
      mineToPar: maybe(row["mine_to_par"]),
      bestTag: typeof row["best_tag"] === "string" ? row["best_tag"] : null,
      bestToPar: maybe(row["best_to_par"]),
    }));
}
