/**
 * Accounts: a tag and a four-digit PIN, arcade style, kept on the studio's server
 * (supabase/migrations/0001_accounts.sql). The server holds a golfer's rep and wardrobe so they
 * follow the golfer from one device to the next.
 *
 * The game works without any of this. With no server configured (VITE_SUPABASE_URL and
 * VITE_SUPABASE_KEY at build time), `accountsOn` is false and everything stays on the device as before.
 */
import type { Locker } from "./locker";

export interface Save {
  rep: number;
  repEarned: number;
  locker: Locker | Record<string, never>;
}

export type SignInFailure = "tag" | "pin" | "wrong-pin" | "locked" | "offline";
export type SignIn = ({ ok: true; token: string; tag: string; created: boolean } & Save) | { ok: false; reason: SignInFailure; seconds?: number };

export interface Server {
  url: string;
  key: string;
}

const env = import.meta.env as Record<string, string | undefined>;
export const SERVER: Server | null = env["VITE_SUPABASE_URL"] && env["VITE_SUPABASE_KEY"] ? { url: env["VITE_SUPABASE_URL"].replace(/\/$/, ""), key: env["VITE_SUPABASE_KEY"] } : null;
export const accountsOn = SERVER !== null;

/** A tag as the server keeps it: capitals and digits. */
export const cleanTag = (tag: string): string => tag.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
export const validTag = (tag: string): boolean => /^[A-Z0-9]{3,12}$/.test(tag);
export const validPin = (pin: string): boolean => /^[0-9]{4}$/.test(pin);

type Fetch = (input: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

async function call(server: Server, name: string, args: Record<string, unknown>, fetcher: Fetch): Promise<Record<string, unknown> | null> {
  try {
    const response = await fetcher(`${server.url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: server.key, Authorization: `Bearer ${server.key}` },
      body: JSON.stringify(args),
    });
    if (!response.ok) return null;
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
  const body = await call(server, "teejam_save", { p_token: token, p_rep: data.rep, p_rep_earned: Math.max(data.repEarned, data.rep), p_locker: data.locker }, fetcher);
  return body !== null && body["ok"] === true;
}

/**
 * Which copy to keep when a golfer signs in on a device that already has progress.
 * A new account takes what is on the device. Otherwise the copy that has earned more rep over its
 * life wins whole (rep, wardrobe and all), so a purchase is never half kept.
 */
export function reconcile(device: Save, server: Save, created: boolean): { keep: "device" | "server"; save: Save } {
  if (created || device.repEarned > server.repEarned) return { keep: "device", save: device };
  return { keep: "server", save: server };
}
