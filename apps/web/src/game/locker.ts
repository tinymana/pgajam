/**
 * The locker: what a golfer can wear and carry, what it costs in rep, and how clothes are painted
 * onto the studio's base body.
 *
 * Everything here is cosmetic. Nothing in the locker changes how a shot flies.
 *
 * Clothes are recipes, not pictures. The body's region map (tools/bake_body_regions.py) says, for
 * each texel of the skin texture, which part of the body it is on and where; `paintBody` colours
 * the texels a garment covers and leaves the rest of the studio's texture alone.
 */

import patternList from "../assets/patterns/patterns.json";
import { GEAR } from "./gear";

export type Slot = "body" | "skin" | "hair" | "top" | "bottom" | "shoes" | "glove" | "ball" | "line" | "light" | "hat" | "eyewear" | "chain" | "bag";
export const SLOTS: { id: Slot; label: string }[] = [
  { id: "top", label: "TOPS" },
  { id: "bottom", label: "BOTTOMS" },
  { id: "shoes", label: "SHOES" },
  { id: "hat", label: "HATS" },
  { id: "eyewear", label: "SHADES" },
  { id: "chain", label: "CHAINS" },
  { id: "bag", label: "BAGS" },
  { id: "glove", label: "GLOVE" },
  { id: "body", label: "GOLFER" },
  { id: "hair", label: "HAIR" },
  { id: "skin", label: "SKIN" },
  { id: "ball", label: "BALL" },
  { id: "line", label: "AIM LINE" },
  { id: "light", label: "CUP LIGHT" },
];

type Rgb = [number, number, number];
type TopPattern = "solid" | "hoops" | "pin" | "block" | "argyle" | "flame" | "split";
type BottomPattern = "solid" | "plaid" | "stripe";

export interface Item {
  id: string;
  slot: Slot;
  name: string;
  /** Rep to buy it. Free items are owned from the start. */
  price: number;
  /** Colours shown on its tile in the locker. */
  swatch: string[];
  tone?: string;
  color?: string;
  second?: string;
  trim?: string;
  /** Tops: how far down the arm the sleeve reaches (0 = sleeveless, 1 = wrist). Bottoms: how far down the leg. */
  reach?: number;
  collar?: boolean;
  pattern?: TopPattern | BottomPattern;
  sock?: string;
  /** The aim line's "any colour you like" item. */
  custom?: boolean;
  /** Cup lights: follows the aim line's colour. */
  matchLine?: boolean;
  /** Cup lights: cycles through every colour. */
  rainbow?: boolean;
  /** Items from a weekly drop, and patterns, carry how rare they are. */
  rarity?: Rarity;
  /** A studio pattern printed on the item: its place in the pattern atlas. */
  tile?: number;
  /** A studio model worn on the body: its key in gear.ts. */
  gear?: string;
}
export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

const top = (id: string, name: string, price: number, color: string, extra: Partial<Item> = {}): Item => ({
  id: `top-${id}`,
  slot: "top",
  name,
  price,
  color,
  reach: 0.36,
  collar: true,
  pattern: "solid",
  trim: color,
  swatch: [color, ...(extra.second ? [extra.second] : [])],
  ...extra,
});
const bottom = (id: string, name: string, price: number, color: string, reach: number, extra: Partial<Item> = {}): Item => ({
  id: `bottom-${id}`,
  slot: "bottom",
  name,
  price,
  color,
  reach,
  pattern: "solid",
  swatch: [color, ...(extra.second ? [extra.second] : [])],
  ...extra,
});
const SHORTS = 0.44;
const TROUSERS = 0.97;

export const ITEMS: Item[] = [
  // The studio's base model, untouched, is always there in every clothing slot.
  { id: "top-none", slot: "top", name: "Base layer", price: 0, swatch: ["#b9bfcc"] },
  top("white-polo", "Clubhouse Polo", 0, "#f4f4f0", { trim: "#1c2a5a", swatch: ["#f4f4f0", "#1c2a5a"] }),
  top("navy-polo", "Navy Polo", 0, "#1c2a5a", { trim: "#f4f4f0", swatch: ["#1c2a5a", "#f4f4f0"] }),
  top("sunday-red", "Final Round Red", 150, "#d0121f", { trim: "#111111", swatch: ["#d0121f", "#111111"] }),
  top("mint-tee", "Mint Tee", 150, "#7fe3c0", { collar: false }),
  top("black-long", "Night Shift Long Sleeve", 250, "#15151a", { reach: 0.97, collar: false, trim: "#ffcf1f", swatch: ["#15151a", "#ffcf1f"] }),
  top("hoops", "Seaside Hoops", 300, "#f4f4f0", { pattern: "hoops", second: "#1e6fd0", trim: "#1e6fd0" }),
  top("pinstripe", "Pinstripe Pro", 300, "#f4f4f0", { pattern: "pin", second: "#c2185b", trim: "#c2185b" }),
  top("block", "Colour Block", 400, "#ff7a00", { pattern: "block", second: "#2b1a6b", trim: "#2b1a6b" }),
  top("split", "Half and Half", 500, "#e6007e", { pattern: "split", second: "#00c2d1", trim: "#111111" }),
  top("vest", "Sleeveless Heat", 500, "#ffcf1f", { reach: 0, collar: false, trim: "#111111", swatch: ["#ffcf1f", "#111111"] }),
  top("argyle", "Argyle Legend", 800, "#1f4f3a", { pattern: "argyle", second: "#f0d48a", trim: "#f0d48a" }),
  top("hot-streak", "Hot Streak", 1500, "#16101e", { pattern: "flame", second: "#ff5a00", trim: "#ffcf1f", collar: false }),
  top("gold", "24 Karat", 3000, "#e6b422", { pattern: "pin", second: "#fff1a8", trim: "#111111" }),

  { id: "bottom-none", slot: "bottom", name: "Base layer", price: 0, swatch: ["#6b6f7a"] },
  bottom("khaki-shorts", "Khaki Shorts", 0, "#c9b28a", SHORTS),
  bottom("navy-trousers", "Navy Trousers", 0, "#1a2244", TROUSERS),
  bottom("white-shorts", "White Shorts", 100, "#f1f1ec", SHORTS),
  bottom("black-trousers", "Black Trousers", 150, "#17171c", TROUSERS),
  bottom("stone-trousers", "Stone Trousers", 150, "#cfc6b4", TROUSERS),
  bottom("stripe-shorts", "Racer Shorts", 300, "#15151a", SHORTS, { pattern: "stripe", second: "#ffcf1f" }),
  bottom("plaid-shorts", "Loud Plaid Shorts", 450, "#d0121f", SHORTS, { pattern: "plaid", second: "#ffe9a8" }),
  bottom("plaid-trousers", "Loud Plaid Trousers", 700, "#1e6fd0", TROUSERS, { pattern: "plaid", second: "#ff7ab6" }),
  bottom("gold-trousers", "Gold Standard", 2500, "#e6b422", TROUSERS, { pattern: "stripe", second: "#111111" }),

  { id: "shoes-none", slot: "shoes", name: "Barefoot", price: 0, swatch: ["#e69a77"] },
  { id: "shoes-white", slot: "shoes", name: "Classic Whites", price: 0, color: "#f4f4f0", second: "#d9d9d2", sock: "#f4f4f0", swatch: ["#f4f4f0"] },
  { id: "shoes-black", slot: "shoes", name: "Black Spikes", price: 100, color: "#17171c", second: "#f4f4f0", sock: "#17171c", swatch: ["#17171c", "#f4f4f0"] },
  { id: "shoes-saddle", slot: "shoes", name: "Saddle Brown", price: 200, color: "#7a4a22", second: "#f1e6cf", sock: "#f1e6cf", swatch: ["#7a4a22", "#f1e6cf"] },
  { id: "shoes-volt", slot: "shoes", name: "Volt Runners", price: 400, color: "#c8ff1a", second: "#15151a", sock: "#15151a", swatch: ["#c8ff1a", "#15151a"] },
  { id: "shoes-flamingo", slot: "shoes", name: "Flamingos", price: 600, color: "#ff5a8a", second: "#ffffff", sock: "#ffffff", swatch: ["#ff5a8a", "#ffffff"] },
  { id: "shoes-gold", slot: "shoes", name: "Gold Soles", price: 2000, color: "#17171c", second: "#e6b422", sock: "#17171c", swatch: ["#17171c", "#e6b422"] },

  { id: "glove-none", slot: "glove", name: "No glove", price: 0, swatch: ["#e69a77"] },
  { id: "glove-white", slot: "glove", name: "White Cabretta", price: 0, color: "#f4f4f0", swatch: ["#f4f4f0"] },
  { id: "glove-black", slot: "glove", name: "Black Glove", price: 100, color: "#17171c", swatch: ["#17171c"] },
  { id: "glove-red", slot: "glove", name: "Red Glove", price: 200, color: "#d0121f", swatch: ["#d0121f"] },
  { id: "glove-gold", slot: "glove", name: "Gold Glove", price: 1200, color: "#e6b422", swatch: ["#e6b422"] },

  { id: "hair-none", slot: "hair", name: "Clean shaven", price: 0, swatch: ["#e69a77"] },
  { id: "hair-black", slot: "hair", name: "Black Buzz", price: 0, color: "#1a1614", swatch: ["#1a1614"] },
  { id: "hair-brown", slot: "hair", name: "Brown Buzz", price: 0, color: "#4a2f1c", swatch: ["#4a2f1c"] },
  { id: "hair-blond", slot: "hair", name: "Blond Buzz", price: 0, color: "#c9a25a", swatch: ["#c9a25a"] },
  { id: "hair-red", slot: "hair", name: "Ginger Buzz", price: 0, color: "#a8481c", swatch: ["#a8481c"] },
  { id: "hair-silver", slot: "hair", name: "Silver Buzz", price: 0, color: "#b9bcc2", swatch: ["#b9bcc2"] },
  { id: "hair-pink", slot: "hair", name: "Bubblegum Buzz", price: 300, color: "#ff5a8a", swatch: ["#ff5a8a"] },
  { id: "hair-blue", slot: "hair", name: "Electric Buzz", price: 300, color: "#1e8bff", swatch: ["#1e8bff"] },

  // Who you play as. All free; everything else in the locker fits any of them. Each golfer's swatch is his or her skin.
  { id: "body-him", slot: "body", name: "Him 1", price: 0, swatch: ["#b57d58"] },
  { id: "body-him-2", slot: "body", name: "Him 2", price: 0, swatch: ["#7a4314"] },
  { id: "body-him-3", slot: "body", name: "Him 3", price: 0, swatch: ["#b68868"] },
  { id: "body-him-4", slot: "body", name: "Him 4", price: 0, swatch: ["#844a20"] },
  { id: "body-him-5", slot: "body", name: "Him 5", price: 0, swatch: ["#85470d"] },
  { id: "body-her", slot: "body", name: "Her 1", price: 0, swatch: ["#ce8762"] },
  { id: "body-her-2", slot: "body", name: "Her 2", price: 0, swatch: ["#8c4b23"] },
  { id: "body-her-3", slot: "body", name: "Her 3", price: 0, swatch: ["#ce906a"] },
  { id: "body-her-4", slot: "body", name: "Her 4", price: 0, swatch: ["#9c6037"] },
  { id: "skin-none", slot: "skin", name: "Studio tone", price: 0, swatch: ["#e69a77"] },
  { id: "skin-porcelain", slot: "skin", name: "Porcelain", price: 0, tone: "#f6d3bd", swatch: ["#f6d3bd"] },
  { id: "skin-sand", slot: "skin", name: "Sand", price: 0, tone: "#e0b088", swatch: ["#e0b088"] },
  { id: "skin-honey", slot: "skin", name: "Honey", price: 0, tone: "#c68c5a", swatch: ["#c68c5a"] },
  { id: "skin-chestnut", slot: "skin", name: "Chestnut", price: 0, tone: "#99603a", swatch: ["#99603a"] },
  { id: "skin-umber", slot: "skin", name: "Umber", price: 0, tone: "#6e4026", swatch: ["#6e4026"] },
  { id: "skin-ebony", slot: "skin", name: "Ebony", price: 0, tone: "#472a1c", swatch: ["#472a1c"] },

  { id: "ball-white", slot: "ball", name: "Tour White", price: 0, color: "#ffffff", swatch: ["#ffffff"] },
  { id: "ball-yellow", slot: "ball", name: "Optic Yellow", price: 100, color: "#f2ff3a", swatch: ["#f2ff3a"] },
  { id: "ball-orange", slot: "ball", name: "Range Orange", price: 150, color: "#ff8a1e", swatch: ["#ff8a1e"] },
  { id: "ball-pink", slot: "ball", name: "Hot Pink", price: 200, color: "#ff5a9e", swatch: ["#ff5a9e"] },
  { id: "ball-lime", slot: "ball", name: "Slime Lime", price: 200, color: "#7dff3a", swatch: ["#7dff3a"] },
  { id: "ball-ice", slot: "ball", name: "Ice Blue", price: 300, color: "#7ad7ff", swatch: ["#7ad7ff"] },
  { id: "ball-gold", slot: "ball", name: "Gold Nugget", price: 1500, color: "#ffc832", swatch: ["#ffc832"] },

  { id: "line-gold", slot: "line", name: "Gold", price: 0, color: "#ffe14d", swatch: ["#ffe14d"] },
  { id: "line-white", slot: "line", name: "Chalk", price: 50, color: "#ffffff", swatch: ["#ffffff"] },
  { id: "line-cyan", slot: "line", name: "Laser Cyan", price: 150, color: "#3af2ff", swatch: ["#3af2ff"] },
  { id: "line-pink", slot: "line", name: "Neon Pink", price: 150, color: "#ff4fa8", swatch: ["#ff4fa8"] },
  { id: "line-lime", slot: "line", name: "Acid Lime", price: 150, color: "#9dff3a", swatch: ["#9dff3a"] },
  { id: "line-red", slot: "line", name: "Red Alert", price: 150, color: "#ff3a2e", swatch: ["#ff3a2e"] },
  { id: "line-custom", slot: "line", name: "Colour Wheel", price: 1000, custom: true, swatch: ["#ff3a2e", "#ffe14d", "#3af2ff", "#b44dff"] },
  // The light that rises out of the cup: what you aim at, from the tee to the last putt.
  { id: "light-match", slot: "light", name: "Match Aim Line", price: 0, matchLine: true, swatch: ["#ffe14d", "#ffffff"] },
  { id: "light-white", slot: "light", name: "Floodlight", price: 100, color: "#ffffff", swatch: ["#ffffff"] },
  { id: "light-gold", slot: "light", name: "Trophy Gold", price: 250, color: "#ffc21a", swatch: ["#ffc21a"] },
  { id: "light-cyan", slot: "light", name: "Ice Beam", price: 250, color: "#3af2ff", swatch: ["#3af2ff"] },
  { id: "light-pink", slot: "light", name: "Hot Pink", price: 250, color: "#ff4fa8", swatch: ["#ff4fa8"] },
  { id: "light-lime", slot: "light", name: "Radioactive", price: 250, color: "#9dff3a", swatch: ["#9dff3a"] },
  { id: "light-red", slot: "light", name: "Siren", price: 250, color: "#ff3a2e", swatch: ["#ff3a2e"] },
  { id: "light-violet", slot: "light", name: "Ultraviolet", price: 250, color: "#b44dff", swatch: ["#b44dff"] },
  { id: "light-rainbow", slot: "light", name: "Disco", price: 2000, rainbow: true, swatch: ["#ff3a2e", "#ffe14d", "#9dff3a", "#3af2ff", "#b44dff"] },
];

// The studio's models: hats, shades, chains and shoes (gear.ts), each with a "nothing" to go back to.
const GEAR_SWATCH: Record<Rarity, string> = { common: "#b9bfcc", uncommon: "#7dffb0", rare: "#5fb8ff", epic: "#c98bff", legendary: "#ffcf1f" };
ITEMS.push(
  { id: "hat-none", slot: "hat", name: "No hat", price: 0, swatch: ["#e69a77"] },
  { id: "eyewear-none", slot: "eyewear", name: "No shades", price: 0, swatch: ["#e69a77"] },
  { id: "chain-none", slot: "chain", name: "No chain", price: 0, swatch: ["#e69a77"] },
  { id: "bag-none", slot: "bag", name: "No bag", price: 0, swatch: ["#3a7a2a"] },
  ...GEAR.map((gear): Item => ({ id: `${gear.slot}-${gear.key}`, slot: gear.slot, name: gear.name, price: gear.price, rarity: gear.rarity, swatch: [GEAR_SWATCH[gear.rarity]], gear: gear.key })),
);

const CATALOGUE = new Map(ITEMS.map((item) => [item.id, item]));

// --- Drop Sundays --------------------------------------------------------------------
//
// Every week a new set of items is generated from the week's number, so every player sees the
// same drop. An item's id says which week and which place in the drop it came from, and that is
// all that is stored: the item itself is made again from its id whenever it is needed.

const DAY = 86_400_000;
/** Weeks are counted from Sunday 4 January 1970, 00:00 UTC. A drop lasts one week. */
export const weekOf = (now: number): number => Math.floor((now / DAY - 3) / 7);
/** When the week after `week` begins, in milliseconds since 1970. */
export const weekEnds = (week: number): number => ((week + 1) * 7 + 3) * DAY;
export const DROP_SIZE = 12;

interface Theme {
  name: string;
  word: string;
  colors: [string, string, string];
  accent: string;
}
const THEMES: Theme[] = [
  { name: "MIAMI HEATWAVE", word: "Heatwave", colors: ["#ff4fa8", "#00c2d1", "#ffd23f"], accent: "#ffffff" },
  { name: "MIDNIGHT NEON", word: "Neon", colors: ["#14102a", "#b44dff", "#3af2ff"], accent: "#ff4fa8" },
  { name: "LINKS LEGEND", word: "Heritage", colors: ["#1f4f3a", "#f0d48a", "#7a2e2e"], accent: "#f4f4f0" },
  { name: "DESERT SUNSET", word: "Sunset", colors: ["#ff7a00", "#b3261e", "#ffd08a"], accent: "#2b1a6b" },
  { name: "ARCTIC OPEN", word: "Glacier", colors: ["#e8f6ff", "#7ad7ff", "#1e6fd0"], accent: "#15151a" },
  { name: "JUNGLE JAM", word: "Jungle", colors: ["#0f6b3a", "#c8ff1a", "#ff8a1e"], accent: "#15151a" },
  { name: "ROYAL FLUSH", word: "Royal", colors: ["#4a1a8a", "#e6b422", "#f4f4f0"], accent: "#15151a" },
  { name: "BUBBLEGUM", word: "Bubblegum", colors: ["#ff9ecf", "#9ee7ff", "#fff4a8"], accent: "#ffffff" },
  { name: "BLACKOUT", word: "Blackout", colors: ["#15151a", "#3a3a44", "#d0121f"], accent: "#f4f4f0" },
  { name: "SEVENTIES TOUR", word: "Retro", colors: ["#c96a1b", "#f1e6cf", "#5a3a1c"], accent: "#1f4f3a" },
  { name: "ELECTRIC CITRUS", word: "Citrus", colors: ["#f2ff3a", "#ff8a1e", "#12a15a"], accent: "#15151a" },
  { name: "STARS AND STRIPES", word: "Liberty", colors: ["#1c2a5a", "#d0121f", "#f4f4f0"], accent: "#f4f4f0" },
];

/** How bright a colour looks, 0 to 1. */
function luminance(color: string): number {
  return (parseInt(color.slice(1, 3), 16) * 0.299 + parseInt(color.slice(3, 5), 16) * 0.587 + parseInt(color.slice(5, 7), 16) * 0.114) / 255;
}

/** A small seeded random number source: the same seed always gives the same run of numbers. */
function seeded(seed: number): () => number {
  let a = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RARITY_PRICE: Record<Rarity, [number, number]> = { common: [150, 300], uncommon: [300, 450], rare: [400, 700], epic: [900, 1500], legendary: [2200, 3200] };
/** Which top patterns each rarity may use, so rare things look rare. */
const RARITY_PATTERNS: Record<Rarity, TopPattern[]> = {
  common: ["solid", "block"],
  uncommon: ["block", "hoops"],
  rare: ["hoops", "pin", "split"],
  epic: ["argyle", "split", "hoops"],
  legendary: ["flame", "argyle"],
};
const PATTERN_NAME: Record<TopPattern, string> = { solid: "", block: "Colour Block", hoops: "Hoops", pin: "Pinstripe", split: "Split", argyle: "Argyle", flame: "Flames" };
/** The make-up of every drop: which slot and how rare, in order. The first is the headline piece. */
const DROP_PLAN: [Slot, Rarity][] = [
  ["top", "legendary"],
  ["top", "epic"],
  ["top", "rare"],
  ["top", "common"],
  ["bottom", "epic"],
  ["bottom", "rare"],
  ["bottom", "common"],
  ["shoes", "rare"],
  ["shoes", "common"],
  ["glove", "common"],
  ["ball", "rare"],
  ["line", "rare"],
];

const drops = new Map<number, { theme: Theme; items: Item[] }>();

/** The drop for a week: its theme and its twelve items. Always the same for the same week. */
export function dropFor(week: number): { name: string; items: Item[] } {
  let drop = drops.get(week);
  if (!drop) {
    const rng = seeded(week * 7919 + 17);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;
    const theme = THEMES[((week % THEMES.length) + THEMES.length) % THEMES.length]!;
    const items = DROP_PLAN.map(([slot, rarity], n): Item => {
      // Three colours from the theme, in an order of this item's own.
      const turn = Math.floor(rng() * 3);
      const [a, b, c] = [theme.colors[turn % 3]!, theme.colors[(turn + 1) % 3]!, theme.colors[(turn + 2) % 3]!];
      const [low, high] = RARITY_PRICE[rarity];
      const price = Math.round((low + rng() * (high - low)) / 50) * 50;
      const base = { id: `drop-${week}-${n}`, slot, price, rarity };
      if (slot === "top") {
        const pattern = pick(RARITY_PATTERNS[rarity]);
        const reach = pick(rarity === "common" ? [0.36] : [0.36, 0.36, 0.97, 0]);
        const cut = reach === 0 ? "Vest" : reach > 0.9 ? "Long Sleeve" : "Polo";
        const name = `${theme.word} ${pattern === "solid" ? "" : `${PATTERN_NAME[pattern]} `}${cut}`;
        return { ...base, name, color: a, second: b, trim: rarity === "legendary" ? "#e6b422" : c, reach, collar: reach > 0 && rng() < 0.7, pattern, swatch: [a, b] };
      }
      if (slot === "bottom") {
        const pattern: BottomPattern = rarity === "common" ? "solid" : rarity === "rare" ? "stripe" : "plaid";
        const long = rng() < 0.5;
        return { ...base, name: `${theme.word} ${pattern === "plaid" ? "Plaid " : pattern === "stripe" ? "Racer " : ""}${long ? "Trousers" : "Shorts"}`, color: a, second: b, reach: long ? TROUSERS : SHORTS, pattern, swatch: pattern === "solid" ? [a] : [a, b] };
      }
      if (slot === "shoes") return { ...base, name: `${theme.word} ${rarity === "common" ? "Spikes" : "Runners"}`, color: a, second: b, sock: rng() < 0.5 ? b : "#f4f4f0", swatch: [a, b] };
      if (slot === "glove") return { ...base, name: `${theme.word} Glove`, color: a, swatch: [a] };
      // A ball and an aim line have to show up against grass, so they take the theme's brightest colours.
      const bright = [...theme.colors].sort((p, q) => luminance(q) - luminance(p));
      if (slot === "ball") return { ...base, name: `${theme.word} Ball`, color: bright[0]!, swatch: [bright[0]!] };
      const line = luminance(bright[1]!) > 0.4 ? bright[1]! : bright[0]!;
      return { ...base, name: `${theme.word} Line`, color: line, swatch: [line] };
    });
    drop = { theme, items };
    drops.set(week, drop);
  }
  return { name: drop.theme.name, items: drop.items };
}

// --- Patterns ------------------------------------------------------------------------
//
// The studio's pattern packs. A pattern is bought once and can then be worn as a top, as shorts
// or trousers, on the glove, on the ball, and printed on a cap, bucket hat, visor, beret or golf shoes. A pattern's id is its place in the atlas
// (tools/build_patterns.py), which is why patterns are only ever added at the end.

export const PATTERNS: { name: string; rarity: Rarity; color: string }[] = patternList as { name: string; rarity: Rarity; color: string }[];
/** The atlas is a grid of square tiles, this many across. */
export const PATTERN_COLUMNS = 12;
export const PATTERN_PRICE: Record<Rarity, number> = { common: 250, uncommon: 500, rare: 900, epic: 1600, legendary: 3000 };
const RARITY_ORDER: Rarity[] = ["common", "uncommon", "rare", "epic", "legendary"];

/** What is on sale in the pattern shop: one entry per pattern, cheapest rarity first. Its id is `pat-<place>`. */
export function patternShop(): Item[] {
  return PATTERNS.map((pattern, n) => patternEntry(n)!).sort((a, b) => RARITY_ORDER.indexOf(a.rarity!) - RARITY_ORDER.indexOf(b.rarity!));
}

function patternEntry(n: number): Item | undefined {
  const pattern = PATTERNS[n];
  if (!pattern) return undefined;
  // It is listed under "top" so that highlighting it has somewhere to be tried on; it is worn through the items below.
  return { id: `pat-${n}`, slot: "top", name: pattern.name, price: PATTERN_PRICE[pattern.rarity], rarity: pattern.rarity, swatch: [pattern.color], tile: n, color: pattern.color, trim: pattern.color, reach: 0.36, collar: false };
}

/** The things a pattern can be worn as. Each is owned when its pattern is. */
const PATTERN_WEAR: { key: string; slot: Slot; label: string; reach?: number; gear?: string }[] = [
  { key: "top", slot: "top", label: "Shirt", reach: 0.36 },
  { key: "long", slot: "top", label: "Long Sleeve", reach: 0.97 },
  { key: "shorts", slot: "bottom", label: "Shorts", reach: SHORTS },
  { key: "trousers", slot: "bottom", label: "Trousers", reach: TROUSERS },
  { key: "glove", slot: "glove", label: "Glove" },
  { key: "ball", slot: "ball", label: "Ball" },
  // Printed on a studio model: the model keeps its shape and shading and takes the pattern's colours.
  { key: "cap", slot: "hat", label: "Cap", gear: "cap" },
  { key: "bucket", slot: "hat", label: "Bucket Hat", gear: "bucket" },
  { key: "visor", slot: "hat", label: "Visor", gear: "visor" },
  { key: "beret", slot: "hat", label: "Beret", gear: "beret" },
  { key: "kicks", slot: "shoes", label: "Golf Shoes", gear: "shoegolf" },
];

function patternItem(n: number, key: string): Item | undefined {
  const pattern = PATTERNS[n];
  const wear = PATTERN_WEAR.find((entry) => entry.key === key);
  if (!pattern || !wear) return undefined;
  const item: Item = { id: `pat-${n}-${key}`, slot: wear.slot, name: `${pattern.name} ${wear.label}`, price: 0, rarity: pattern.rarity, swatch: [pattern.color], tile: n, color: pattern.color, trim: pattern.color, collar: false };
  if (wear.reach !== undefined) item.reach = wear.reach;
  if (wear.gear !== undefined) item.gear = wear.gear;
  return item;
}

/** Whether the player has an item: bought outright, or worn from a pattern they have bought. */
export function owns(owned: readonly string[], id: string): boolean {
  if (owned.includes(id)) return true;
  const match = /^pat-(\d+)-[a-z]+$/.exec(id);
  return match !== null && owned.includes(`pat-${match[1]}`);
}

/** Any item, from the standing catalogue, a weekly drop or a pattern, by its id. */
export function itemById(id: string): Item | undefined {
  const fixed = CATALOGUE.get(id);
  if (fixed) return fixed;
  const pattern = /^pat-(\d+)(?:-([a-z]+))?$/.exec(id);
  if (pattern) return pattern[2] ? patternItem(Number(pattern[1]), pattern[2]) : patternEntry(Number(pattern[1]));
  const match = /^drop-(-?\d+)-(\d+)$/.exec(id);
  if (!match) return undefined;
  return dropFor(Number(match[1])).items[Number(match[2])];
}
const BY_ID = { get: itemById, has: (id: string): boolean => itemById(id) !== undefined };

/** The standing catalogue's items for a slot. */
export const itemsIn = (slot: Slot): Item[] => ITEMS.filter((item) => item.slot === slot);
/** Everything a player can pick from in a slot: the standing catalogue, then the drop items they own. */
export function wardrobe(slot: Slot, owned: readonly string[]): Item[] {
  const extra = owned.filter((id) => id.startsWith("drop-")).map(itemById).filter((item): item is Item => item?.slot === slot);
  const printed: Item[] = [];
  for (const id of owned) {
    const match = /^pat-(\d+)$/.exec(id);
    if (!match) continue;
    for (const wear of PATTERN_WEAR) if (wear.slot === slot) printed.push(patternItem(Number(match[1]), wear.key)!);
  }
  return [...itemsIn(slot), ...extra, ...printed];
}

export type Loadout = Record<Slot, string>;

/** A new golfer wears the studio's base model as it was made, and plays the standard ball and line. */
export const STARTER: Loadout = {
  body: "body-him",
  skin: "skin-none",
  hair: "hair-none",
  top: "top-none",
  bottom: "bottom-none",
  shoes: "shoes-none",
  glove: "glove-none",
  ball: "ball-white",
  line: "line-gold",
  light: "light-match",
  hat: "hat-none",
  eyewear: "eyewear-none",
  chain: "chain-none",
  bag: "bag-none",
};

export interface Locker {
  owned: string[];
  equipped: Loadout;
  /** The colour picked on the wheel, once the wheel is owned. */
  lineColor: string;
}

export function newLocker(): Locker {
  return { owned: ITEMS.filter((item) => item.price === 0).map((item) => item.id), equipped: { ...STARTER }, lineColor: "#b44dff" };
}

/** Tidies a locker read from storage: unknown items are dropped and every slot has something valid in it. */
export function repairLocker(raw: unknown): Locker {
  const locker = newLocker();
  if (!raw || typeof raw !== "object") return locker;
  const data = raw as Partial<Locker>;
  if (Array.isArray(data.owned)) {
    for (const id of data.owned) if (typeof id === "string" && BY_ID.has(id) && !locker.owned.includes(id)) locker.owned.push(id);
  }
  if (data.equipped && typeof data.equipped === "object") {
    for (const { id: slot } of SLOTS) {
      const id = (data.equipped as Record<string, unknown>)[slot];
      if (typeof id === "string" && !/^pat-\d+$/.test(id) && BY_ID.get(id)?.slot === slot && owns(locker.owned, id)) locker.equipped[slot] = id;
    }
  }
  if (typeof data.lineColor === "string" && /^#[0-9a-f]{6}$/i.test(data.lineColor)) locker.lineColor = data.lineColor;
  return locker;
}

export type BuyResult = { ok: true; locker: Locker; rep: number } | { ok: false; reason: "owned" | "unknown" | "short"; short?: number };

/** Buys an item with rep. Returns the new locker and balance, or why it could not be bought. */
export function buy(locker: Locker, rep: number, id: string, week: number): BuyResult {
  const item = BY_ID.get(id);
  // A drop's items can only be bought during their own week.
  if (!item || (id.startsWith("drop-") && !id.startsWith(`drop-${week}-`))) return { ok: false, reason: "unknown" };
  // What a pattern is worn as cannot be bought; the pattern itself is.
  if (/^pat-\d+-/.test(id)) return { ok: false, reason: "unknown" };
  if (locker.owned.includes(id)) return { ok: false, reason: "owned" };
  if (rep < item.price) return { ok: false, reason: "short", short: item.price - rep };
  return { ok: true, locker: { ...locker, owned: [...locker.owned, id] }, rep: rep - item.price };
}

/** Puts on an owned item. Anything not owned is ignored. */
export function equip(locker: Locker, id: string): Locker {
  const item = BY_ID.get(id);
  // A pattern's shop entry is not something to wear; its polo, shorts, glove and ball are.
  if (!item || /^pat-\d+$/.test(id) || !owns(locker.owned, id)) return locker;
  return { ...locker, equipped: { ...locker.equipped, [item.slot]: id } };
}

export const ballColor = (loadout: Loadout): string => (BY_ID.get(loadout.ball)?.tile === undefined ? (BY_ID.get(loadout.ball)?.color ?? "#ffffff") : "#ffffff");
/** The pattern printed on the ball, as its place in the atlas, or null for a plain ball. */
/**
 * The studio models a loadout wears, as keys into gear.ts. One printed with a pattern is
 * `<key>#<the pattern's place in the atlas>`.
 */
export function wornGear(loadout: Loadout): string[] {
  const keys: string[] = [];
  for (const slot of ["hat", "eyewear", "chain", "shoes", "bag", "bottom"] as const) {
    const item = BY_ID.get(loadout[slot]);
    if (item?.gear) keys.push(item.tile === undefined ? item.gear : `${item.gear}#${item.tile}`);
  }
  return keys;
}

export const ballTile = (loadout: Loadout): number | null => BY_ID.get(loadout.ball)?.tile ?? null;
export function lineColor(loadout: Loadout, wheel: string): string {
  const item = BY_ID.get(loadout.line);
  return item?.custom ? wheel : (item?.color ?? "#ffe14d");
}
/** The cup light's colour, or "rainbow" for the one that cycles. */
export function cupLight(loadout: Loadout, wheel: string): string {
  const item = BY_ID.get(loadout.light);
  if (item?.rainbow) return "rainbow";
  return item?.color ?? lineColor(loadout, wheel);
}

// --- Painting ----------------------------------------------------------------------

const hex = (value: string): Rgb => [parseInt(value.slice(1, 3), 16), parseInt(value.slice(3, 5), 16), parseInt(value.slice(5, 7), 16)];

/** The studio texture's own skin colour, which skin tones are measured against. */
const BASE_SKIN: Rgb = [230, 154, 119];
const WAIST = 1.03;
const NECKLINE = 1.455;
const enum Part {
  Head = 1,
  Torso = 2,
  ArmL = 3,
  ArmR = 4,
  HandL = 5,
  HandR = 6,
  LegL = 7,
  LegR = 8,
  FootL = 9,
  FootR = 10,
}

/**
 * Paints a loadout onto the body texture.
 *
 * `base` is the studio texture (RGBA, size × size). `regions` is the region map (RGBA,
 * 2·half × half, with half = size / 2): its left square is the rest position, its right square
 * the body part, the distance along the limb, and the baked shading. Returns a new RGBA image.
 */
/** The pattern atlas's pixels (RGBA), its width in pixels, and the side of one tile. */
export interface PatternPixels {
  data: Uint8ClampedArray;
  width: number;
  tile: number;
}

/** How big one repeat of a printed pattern is on the body, in metres. */
const PRINT_SIZE = 0.26;

/**
 * baseSkin is the body's own skin colour in its texture: skin tones are worked out against it, so
 * Porcelain looks the same on any golfer (it defaults to the original golfer's).
 */
export function paintBody(base: Uint8ClampedArray, size: number, regions: Uint8ClampedArray, half: number, loadout: Loadout, patterns?: PatternPixels, baseSkin: Rgb = BASE_SKIN): Uint8ClampedArray {
  const out = new Uint8ClampedArray(base);
  const skin = BY_ID.get(loadout.skin);
  const hair = BY_ID.get(loadout.hair);
  const topItem = BY_ID.get(loadout.top);
  const bottomItem = BY_ID.get(loadout.bottom);
  const shoes = BY_ID.get(loadout.shoes);
  const glove = BY_ID.get(loadout.glove);

  const tone = skin?.tone ? hex(skin.tone) : null;
  const toneScale = tone ? [tone[0] / baseSkin[0], tone[1] / baseSkin[1], tone[2] / baseSkin[2]] : null;
  const hairColor = hair?.color ? hex(hair.color) : null;
  const topColor = topItem?.color ? hex(topItem.color) : null;
  const topSecond = topItem?.second ? hex(topItem.second) : topColor;
  const topTrim = topItem?.trim ? hex(topItem.trim) : topColor;
  const bottomColor = bottomItem?.color ? hex(bottomItem.color) : null;
  const bottomSecond = bottomItem?.second ? hex(bottomItem.second) : bottomColor;
  const shoeColor = shoes?.color && !shoes.gear ? hex(shoes.color) : null;
  const shoeSole = shoes?.second ? hex(shoes.second) : shoeColor;
  const sock = shoes?.sock ? hex(shoes.sock) : null;
  const gloveColor = glove?.color ? hex(glove.color) : null;
  const sleeve = topItem?.reach ?? 0;
  const legReach = bottomItem?.reach ?? 0;
  const BELT: Rgb = [24, 22, 26];
  const print: Rgb = [0, 0, 0];
  /**
   * The colour of a printed pattern at a point on the body. The pattern is wrapped around the
   * body's upright axis like a label round a tin, so it runs unbroken from chest to sleeve. Each
   * repeat is mirrored against its neighbours, which hides the edges of tiles that do not repeat cleanly.
   */
  const printed = (tile: number, around: number, y: number): Rgb | null => {
    if (!patterns) return null;
    const mirror = (v: number): number => {
      const t = ((v % 2) + 2) % 2;
      return t > 1 ? 2 - t : t;
    };
    const u = mirror(((around + Math.PI) * 0.16) / PRINT_SIZE);
    const v = mirror(y / PRINT_SIZE);
    const px = (tile % PATTERN_COLUMNS) * patterns.tile + Math.min(patterns.tile - 1, Math.floor(u * patterns.tile));
    const py = Math.floor(tile / PATTERN_COLUMNS) * patterns.tile + Math.min(patterns.tile - 1, Math.floor((1 - v) * patterns.tile));
    const at = (py * patterns.width + px) * 4;
    print[0] = patterns.data[at]!;
    print[1] = patterns.data[at + 1]!;
    print[2] = patterns.data[at + 2]!;
    return print;
  };
  const step = size / half;
  const stride = half * 2 * 4;

  for (let v = 0; v < size; v++) {
    const rv = Math.min(half - 1, Math.floor(v / step));
    for (let u = 0; u < size; u++) {
      const ru = Math.min(half - 1, Math.floor(u / step));
      const pi = rv * stride + ru * 4;
      const qi = pi + half * 4;
      const part = Math.round(regions[qi]! / 20);
      if (part === 0) continue;
      const x = (regions[pi]! / 255) * 1.2 - 0.6;
      const y = (regions[pi + 1]! / 255) * 1.85;
      const z = (regions[pi + 2]! / 255) * 0.6 - 0.3;
      const along = regions[qi + 1]! / 255;
      const shade = regions[qi + 2]! / 128;
      const o = (v * size + u) * 4;
      const r = base[o]!;
      const g = base[o + 1]!;
      const b = base[o + 2]!;
      const isSkin = Math.max(r, g, b) - Math.min(r, g, b) > 46;

      let paint: Rgb | null = null;
      const around = Math.atan2(z + 0.028, x);
      const arm = part === Part.ArmL || part === Part.ArmR;
      const leg = part === Part.LegL || part === Part.LegR;
      const foot = part === Part.FootL || part === Part.FootR;

      if (topColor && topTrim && topSecond && topItem) {
        const onTorso = part === Part.Torso && y > WAIST && (y < NECKLINE || !isSkin);
        const onSleeve = arm && along < sleeve;
        if (onTorso || onSleeve) {
          paint = topColor;
          const pattern = topItem.pattern;
          if (pattern === "hoops") {
            const band = onSleeve ? Math.floor(along / 0.07) : Math.floor(y / 0.062);
            if (band % 2 === 0) paint = topSecond;
          } else if (pattern === "pin") {
            const band = onSleeve ? (along * 16) % 1 : ((around / Math.PI) * 10 + 10) % 1;
            if (band < 0.3) paint = topSecond;
          } else if (pattern === "block") {
            if (onSleeve || y > 1.33) paint = topSecond;
          } else if (pattern === "split") {
            if (x < 0) paint = topSecond;
          } else if (pattern === "argyle") {
            // Diamonds: a chequer on a grid turned 45 degrees, with thin lines crossing through the diamonds' middles.
            const a = (around / Math.PI) * 5 + 5;
            const h = onSleeve ? along * 5 : y / 0.1;
            const p = a + h;
            const q = a - h + 40;
            if ((Math.floor(p) + Math.floor(q)) % 2 === 0) paint = topSecond;
            const lp = Math.abs((p % 1) - 0.5);
            const lq = Math.abs((q % 1) - 0.5);
            if (lp < 0.04 || lq < 0.04) paint = topTrim === topSecond ? [topColor[0] * 0.6, topColor[1] * 0.6, topColor[2] * 0.6] : topTrim;
          } else if (pattern === "flame") {
            const lick = WAIST + 0.1 + 0.07 * Math.sin(around * 9) + 0.035 * Math.sin(around * 23 + 1.3);
            if (onTorso && y < lick) paint = y < lick - 0.07 ? [255, 207, 31] : topSecond;
            if (onSleeve && along > sleeve - 0.12 - 0.04 * Math.sin(around * 11)) paint = topSecond;
          }
          if (topItem.tile !== undefined) paint = printed(topItem.tile, around, y) ?? topColor;
          // The collar is a band close round the neck, not the whole top of the chest.
          if (topItem.collar && onTorso && y > NECKLINE - 0.008 && x * x + (z + 0.02) * (z + 0.02) < 0.085 * 0.085) paint = topTrim;
          if (onSleeve && sleeve > 0 && along > sleeve - 0.035) paint = topTrim;
        }
      }
      if (bottomColor && bottomSecond && bottomItem) {
        const onHips = part === Part.Torso && y <= WAIST;
        const onLeg = leg && along < legReach;
        if (onHips || onLeg) {
          paint = bottomColor;
          if (bottomItem.pattern === "plaid") {
            const a = Math.floor(y / 0.045);
            const c = Math.floor((around / Math.PI) * 9 + 9);
            if ((a + c) % 2 === 0) paint = bottomSecond;
            if (((y / 0.045) % 1) < 0.14 || (((around / Math.PI) * 9 + 9) % 1) < 0.14) paint = [bottomColor[0] * 0.55, bottomColor[1] * 0.55, bottomColor[2] * 0.55];
          } else if (bottomItem.pattern === "stripe") {
            // A stripe down the outside of each leg.
            if (Math.abs(x) > 0.1 && Math.abs(z + 0.02) < 0.035 && (leg ? Math.abs(x) > 0.16 : Math.abs(x) > 0.15)) paint = bottomSecond;
          }
          if (bottomItem.tile !== undefined) paint = printed(bottomItem.tile, around, y) ?? bottomColor;
          if (onHips && y > WAIST - 0.035) paint = BELT;
        }
      }
      if (shoeColor && shoeSole) {
        if (foot) paint = y < 0.028 ? shoeSole : shoeColor;
        else if (leg && along > 0.94) paint = shoeColor;
        else if (leg && sock && along > 0.88 && along >= legReach) paint = sock;
      } else if (shoes?.gear) {
        // Model shoes: socks on underneath, so the ankle above the collar (and any of the foot
        // that shows through) is sock, not bare skin.
        const sockColor = hex(shoes.sock ?? "#f4f4f0");
        if (foot) paint = sockColor;
        else if (leg && along > 0.86 && along >= legReach) paint = sockColor;
      }
      if (gloveColor && part === Part.HandL) paint = glove?.tile !== undefined ? (printed(glove.tile, around * 4, y * 3) ?? gloveColor) : gloveColor;
      if (hairColor && part === Part.Head && isSkin) {
        const line = 1.705 + Math.max(0, z) * 0.75 - Math.max(0, -z - 0.02) * 1.5;
        if (y > line) paint = hairColor;
      }

      // The base model's own grey layer reaches a little past where these garments end. Where a
      // top is worn, what is left of it becomes collar at the neck and bare skin on the arms.
      if (!paint && topColor && topTrim && !isSkin && r + g + b > 200) {
        if (part === Part.Head && y < 1.56) paint = topItem?.tile !== undefined ? (printed(topItem.tile, Math.atan2(z + 0.028, x), y) ?? topColor) : topColor;
        else if (arm || part === Part.HandL || part === Part.HandR) {
          const bare = tone ?? baseSkin;
          paint = [bare[0] * 1.02, bare[1] * 1.02, bare[2] * 1.02];
        }
      }

      if (paint) {
        // Cloth keeps the texture's baked shading, softened, so folds and form still read.
        const s = 0.55 + 0.45 * Math.min(1.35, shade);
        out[o] = paint[0] * s;
        out[o + 1] = paint[1] * s;
        out[o + 2] = paint[2] * s;
      } else if (toneScale && isSkin) {
        out[o] = r * toneScale[0]!;
        out[o + 1] = g * toneScale[1]!;
        out[o + 2] = b * toneScale[2]!;
      }
    }
  }
  return out;
}
