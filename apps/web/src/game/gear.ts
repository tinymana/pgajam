/**
 * Gear: the studio's models a golfer can wear, and how each one is fitted to the body.
 *
 * A model is one unit across its widest horizontal side, stands on y = 0 and faces +z. A fit says
 * how wide it is in metres, where its base goes on the body at rest (x to the golfer's left,
 * y up, z forward), and how it is turned. Fits were set by eye against the body in its rest pose.
 */
import type { Rarity } from "./locker";

export type GearSlot = "hat" | "eyewear" | "chain" | "shoes" | "bag";

export interface Gear {
  /** File name in assets/gear, without its extension. Also the item's id after the slot. */
  key: string;
  slot: GearSlot;
  name: string;
  rarity: Rarity;
  price: number;
  /** Metres across. */
  width: number;
  at: [number, number, number];
  /** Degrees: tipped back (negative) or forward about the side-to-side axis. */
  pitch?: number;
  /** Degrees: turned about the upright axis. */
  yaw?: number;
  /** Chains: hung round the neck and down the chest by bending the model, instead of being placed whole. */
  drape?: boolean;
  /**
   * From the fan pack: models made in the likeness of real teams' and makers' goods, in the game
   * at the creative director's instruction for private play (DECISIONS D-31). They are left out
   * of the build when FAN_PACK is false, and must come out before any public release.
   */
  fan?: boolean;
}

/** Set to false (or build with VITE_FAN_PACK=0) to leave the fan pack out. */
export const FAN_PACK = import.meta.env["VITE_FAN_PACK"] !== "0";

const HEAD_Z = -0.015;
const hat = (key: string, name: string, rarity: Rarity, price: number, width: number, y: number, z = HEAD_Z, extra: Partial<Gear> = {}): Gear => ({ key, slot: "hat", name, rarity, price, width, at: [0, y, z], ...extra });
const cap = (key: string, name: string): Gear => hat(key, name, "rare", 800, 0.29, 1.675, 0, { fan: true });
const chain = (key: string, name: string, rarity: Rarity, price: number, width: number): Gear => ({ key, slot: "chain", name, rarity, price, width, at: [0, 0, 0], drape: true });
const shoe = (key: string, name: string, rarity: Rarity, price: number, extra: Partial<Gear> = {}): Gear => ({ key, slot: "shoes", name, rarity, price, width: 0.335, at: [0.203, -0.012, 0.03], yaw: 84, ...extra });

const ALL: Gear[] = [
  hat("cap", "Golf Cap", "common", 300, 0.29, 1.675, 0),
  hat("visor", "Sun Visor", "common", 300, 0.27, 1.675, 0.02),
  hat("bucket", "Bucket Hat", "uncommon", 500, 0.36, 1.66),
  hat("beret", "Beret", "uncommon", 500, 0.3, 1.685),
  hat("cabbie", "Cabbie Cap", "uncommon", 600, 0.28, 1.675, -0.01),
  hat("fedora", "Fedora", "uncommon", 600, 0.35, 1.67),
  hat("ushanka", "Ushanka", "rare", 900, 0.3, 1.62),
  hat("propeller", "Propeller Beanie", "rare", 900, 0.29, 1.675, -0.01),
  hat("hotdog", "Hot Dog Hat", "rare", 1000, 0.4, 1.62),
  hat("sombrero", "Sombrero", "rare", 1200, 0.62, 1.5),
  hat("beerhat", "Beer Mug Hat", "epic", 1500, 0.28, 1.69),
  hat("wizard", "Wizard Hat", "epic", 1600, 0.42, 1.7),
  hat("viking", "Viking Helmet", "epic", 1800, 0.34, 1.65),
  hat("balaclava", "Polar Bear Hood", "epic", 2000, 0.42, 1.42),
  hat("cheesehead", "Cheese Wedge Hat", "rare", 1000, 0.42, 1.68, HEAD_Z, { fan: true }),
  cap("capredsox", "Boston Cap"),
  cap("capcubs", "Chicago North Cap"),
  cap("capwhitesox", "Chicago South Cap"),
  cap("capdodgers", "Los Angeles Cap"),
  cap("capangels", "Anaheim Cap"),
  cap("capyankees", "New York Cap"),
  cap("caplions", "Detroit Cap"),

  { key: "sunglasses", slot: "eyewear", name: "Sport Shades", rarity: "uncommon", price: 500, width: 0.165, at: [0, 1.667, 0.015] },
  { key: "rayban", slot: "eyewear", name: "Classic Shades", rarity: "rare", price: 700, width: 0.165, at: [0, 1.665, 0.012], fan: true },

  // The rope chain is modelled lying flat, so it is worn whole, as a collar; the others hang and are draped.
  { key: "chainrope", slot: "chain", name: "Rope Chain", rarity: "uncommon", price: 700, width: 0.22, at: [0, 1.45, -0.02], pitch: -15 },
  chain("chaincuban", "Cuban Link", "rare", 1200, 0.2),
  chain("chaincross", "Cross Chain", "epic", 1800, 0.17),
  chain("chaingolf", "Golf Pendant", "epic", 2000, 0.17),
  chain("chainteejam", "Tee Jam Pendant", "legendary", 3000, 0.16),

  // Bags stand on the ground behind the golfer, on the side away from the target.
  { key: "bagstand", slot: "bag", name: "Stand Bag", rarity: "common", price: 400, width: 0.86, at: [-0.55, 0, -1.25], yaw: 200 },
  { key: "bagcart", slot: "bag", name: "Tour Staff Bag", rarity: "uncommon", price: 700, width: 0.51, at: [-0.55, 0, -1.25], yaw: 200 },

  shoe("shoegolf", "Tour Golf Shoes", "common", 300),
  shoe("shoeclassic", "Saddle Golf Shoes", "uncommon", 500),
  shoe("shoeadidas", "Shell-Toe Sneakers", "rare", 800, { fan: true }),
  shoe("shoevans", "Skate Lows", "rare", 800, { fan: true }),
  shoe("shoechuck", "Canvas High-Tops", "rare", 800, { fan: true }),
  shoe("shoecloud", "Cloud Runners", "rare", 900, { fan: true }),
  shoe("shoejordan", "High-Top Reds", "epic", 1500, { fan: true }),
  shoe("sandal", "Cork Sandals", "uncommon", 400, { width: 0.32, fan: true }),
];

export const GEAR: Gear[] = ALL.filter((gear) => FAN_PACK || !gear.fan);
const BY_KEY = new Map(GEAR.map((gear) => [gear.key, gear]));
export const gearByKey = (key: string): Gear | undefined => BY_KEY.get(key);
/** The bone each kind of gear rides on. Shoes ride on both feet; a bag rides on nothing and stands on the ground. */
export const GEAR_BONE: Record<Exclude<GearSlot, "bag">, string> = { hat: "Head", eyewear: "Head", chain: "Spine", shoes: "LeftFoot" };

/**
 * Hangs a chain on the body: the model is a flat loop standing upright, and its height is laid
 * along a path that runs up the chest to the collar and then back over the shoulders to the nape
 * of the neck. Takes and returns positions in metres in the body's rest space (x, y, z triples).
 */
export function drapeChain(positions: ArrayLike<number>, width: number): Float32Array {
  const COLLAR_Y = 1.445;
  const COLLAR_Z = 0.1;
  const NAPE_Y = 1.485;
  const NAPE_Z = -0.095;
  /** How far the chest comes forward for each metre down from the collar. */
  const SLOPE = 0.2;
  let height = 0;
  for (let i = 1; i < positions.length; i += 3) height = Math.max(height, positions[i]! * width);
  const back = Math.hypot(NAPE_Y - COLLAR_Y, NAPE_Z - COLLAR_Z);
  const front = Math.max(0.02, height - back);
  const downY = 1 / Math.hypot(1, SLOPE);
  const downZ = SLOPE * downY;
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]! * width;
    const y = positions[i + 1]! * width;
    const depth = positions[i + 2]! * width;
    let py: number;
    let pz: number;
    let ny: number;
    let nz: number;
    if (y <= front) {
      const below = front - y;
      py = COLLAR_Y - below * downY;
      pz = COLLAR_Z + below * downZ;
      ny = downZ;
      nz = downY;
    } else {
      const u = Math.min(1, (y - front) / back);
      py = COLLAR_Y + (NAPE_Y - COLLAR_Y) * u;
      pz = COLLAR_Z + (NAPE_Z - COLLAR_Z) * u;
      ny = -(NAPE_Z - COLLAR_Z) / back;
      nz = (NAPE_Y - COLLAR_Y) / back;
    }
    out[i] = x;
    out[i + 1] = py + ny * depth;
    out[i + 2] = pz + nz * depth;
  }
  return out;
}
