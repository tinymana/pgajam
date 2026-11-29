/**
 * The fan pack: models made in the likeness of real teams' and makers' goods, in the game at the
 * creative director's instruction for private play (DECISIONS D-31). Everything about them lives
 * here and in assets/fanpack. Building with VITE_FAN_PACK=0 swaps this file for fanpack.off.ts, so
 * neither the entries nor the files reach the build. All of it must come out before any public release.
 */
import type { Gear } from "./gear";

const cap = (key: string, name: string): Gear => ({ key, slot: "hat", name, rarity: "rare", price: 800, width: 0.29, at: [0, 1.675, 0], fan: true });
const shoe = (key: string, name: string, rarity: Gear["rarity"], price: number, width = 0.335): Gear => ({ key, slot: "shoes", name, rarity, price, width, at: [0.203, -0.012, 0.03], yaw: 84, fan: true });

export const FAN_GEAR: Gear[] = [
  { key: "cheesehead", slot: "hat", name: "Cheese Wedge Hat", rarity: "rare", price: 1000, width: 0.42, at: [0, 1.68, -0.015], fan: true },
  cap("capredsox", "Boston Cap"),
  cap("capcubs", "Chicago North Cap"),
  cap("capwhitesox", "Chicago South Cap"),
  cap("capdodgers", "Los Angeles Cap"),
  cap("capangels", "Anaheim Cap"),
  cap("capyankees", "New York Cap"),
  cap("caplions", "Detroit Cap"),
  { key: "rayban", slot: "eyewear", name: "Classic Shades", rarity: "rare", price: 700, width: 0.165, at: [0, 1.665, 0.012], fan: true },
  shoe("shoeadidas", "Shell-Toe Sneakers", "rare", 800),
  shoe("shoevans", "Skate Lows", "rare", 800),
  shoe("shoechuck", "Canvas High-Tops", "rare", 800),
  shoe("shoecloud", "Cloud Runners", "rare", 900),
  shoe("shoejordan", "High-Top Reds", "epic", 1500),
  shoe("sandal", "Cork Sandals", "uncommon", 400, 0.32),
];

export const FAN_MESHES: Record<string, string> = import.meta.glob<string>("../assets/fanpack/*.bin", { eager: true, query: "?url", import: "default" });
export const FAN_SKINS: Record<string, string> = import.meta.glob<string>("../assets/fanpack/*.jpg", { eager: true, import: "default" });
export const FAN_THUMBS: Record<string, string> = import.meta.glob<string>("../assets/fanpack/thumb/*.jpg", { eager: true, import: "default" });
