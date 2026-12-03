import { describe, expect, it } from "vitest";
import { DROP_SIZE, ITEMS, PATTERNS, PATTERN_COLUMNS, PATTERN_PRICE, SLOTS, STARTER, ballColor, ballTile, buy, cupLight, dropFor, equip, itemById, itemsIn, lineColor, newLocker, owns, paintBody, patternShop, repairLocker, wardrobe, weekEnds, weekOf, wornGear } from "./locker";

describe("locker", () => {
  it("has a free item in every slot, and unique ids", () => {
    for (const { id } of SLOTS) expect(itemsIn(id).some((item) => item.price === 0)).toBe(true);
    expect(new Set(ITEMS.map((item) => item.id)).size).toBe(ITEMS.length);
  });

  it("starts owning every free item and nothing else", () => {
    const locker = newLocker();
    expect(locker.owned.sort()).toEqual(ITEMS.filter((item) => item.price === 0).map((item) => item.id).sort());
    expect(locker.equipped).toEqual(STARTER);
  });

  it("buying takes the price from rep, once", () => {
    const first = buy(newLocker(), 500, "top-hoops", 0);
    expect(first.ok && first.rep).toBe(200);
    if (!first.ok) return;
    expect(buy(first.locker, 200, "top-hoops", 0)).toEqual({ ok: false, reason: "owned" });
  });

  it("will not sell what the player cannot afford", () => {
    expect(buy(newLocker(), 299, "top-hoops", 0)).toEqual({ ok: false, reason: "short", short: 1 });
  });

  it("only wears what is owned", () => {
    const locker = newLocker();
    expect(equip(locker, "top-gold").equipped.top).toBe("top-none");
    expect(equip(locker, "top-white-polo").equipped.top).toBe("top-white-polo");
  });

  it("repairs a damaged or tampered save", () => {
    const locker = repairLocker({ owned: ["top-hoops", "nonsense", 4], equipped: { top: "top-gold", bottom: "top-hoops", shoes: "shoes-white" }, lineColor: "red" });
    expect(locker.owned).toContain("top-hoops");
    expect(locker.owned).not.toContain("nonsense");
    expect(locker.equipped.top).toBe("top-none");
    expect(locker.equipped.bottom).toBe("bottom-none");
    expect(locker.equipped.shoes).toBe("shoes-white");
    expect(locker.lineColor).toBe(newLocker().lineColor);
    expect(repairLocker("junk")).toEqual(newLocker());
  });

  it("leaves the studio texture untouched for the starter look, and paints only where a garment covers", () => {
    // One texel of torso at chest height, one texel with no body.
    const base = new Uint8ClampedArray([180, 185, 195, 255, 10, 10, 10, 255, 0, 0, 0, 255, 0, 0, 0, 255]);
    const regions = new Uint8ClampedArray(2 * 1 * 4);
    regions.set([128, Math.round((1.2 / 1.85) * 255), 128, 255], 0);
    regions.set([40, 128, 128, 255], 4);
    expect(Array.from(paintBody(base, 2, regions, 1, STARTER))).toEqual(Array.from(base));
    const painted = paintBody(base, 2, regions, 1, { ...STARTER, top: "top-sunday-red" });
    expect(painted[0]).toBeGreaterThan(150);
    expect(painted[1]).toBeLessThan(60);
  });
});

describe("drop sundays", () => {
  it("a week starts on Sunday at midnight UTC and lasts seven days", () => {
    const sunday = Date.UTC(2026, 10, 29);
    expect(new Date(sunday).getUTCDay()).toBe(0);
    expect(weekOf(sunday)).toBe(weekOf(sunday - 1) + 1);
    expect(weekOf(sunday + 7 * 86_400_000 - 1)).toBe(weekOf(sunday));
    expect(weekEnds(weekOf(sunday))).toBe(sunday + 7 * 86_400_000);
  });

  it("the same week always gives the same drop, and a different week a different one", () => {
    const week = weekOf(Date.UTC(2026, 10, 29));
    const strip = (w: number): string => JSON.stringify(dropFor(w).items.map((item) => ({ ...item, id: "" })));
    expect(JSON.stringify(dropFor(week))).toBe(JSON.stringify(dropFor(week)));
    expect(strip(week)).not.toBe(strip(week + 1));
    expect(dropFor(week).name).not.toBe(dropFor(week + 1).name);
  });

  it("every drop has twelve priced items, a legendary headline, and ids that find the item again", () => {
    for (let week = 2960; week < 2990; week++) {
      const drop = dropFor(week);
      expect(drop.items).toHaveLength(DROP_SIZE);
      expect(drop.items[0]!.rarity).toBe("legendary");
      for (const item of drop.items) {
        expect(item.price).toBeGreaterThanOrEqual(150);
        expect(item.name.trim()).toBe(item.name);
        expect(item.name).not.toMatch(/  /);
        expect(itemById(item.id)).toBe(item);
        expect(item.swatch.length).toBeGreaterThan(0);
      }
    }
  });

  it("drop items can only be bought in their own week, and then stay in the wardrobe", () => {
    const item = dropFor(3000).items[3]!;
    expect(buy(newLocker(), 99_999, item.id, 3001)).toEqual({ ok: false, reason: "unknown" });
    const bought = buy(newLocker(), 99_999, item.id, 3000);
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;
    expect(wardrobe(item.slot, bought.locker.owned)).toContain(item);
    expect(equip(bought.locker, item.id).equipped[item.slot]).toBe(item.id);
    // A save that owns it keeps it after the week has passed.
    expect(repairLocker(JSON.parse(JSON.stringify(equip(bought.locker, item.id)))).equipped[item.slot]).toBe(item.id);
  });
});

describe("patterns", () => {
  it("every pattern is in the shop once, priced by its rarity, cheapest first", () => {
    const shop = patternShop();
    expect(shop).toHaveLength(PATTERNS.length);
    expect(new Set(shop.map((item) => item.id)).size).toBe(PATTERNS.length);
    for (const item of shop) expect(item.price).toBe(PATTERN_PRICE[item.rarity!]);
    for (let i = 1; i < shop.length; i++) expect(shop[i]!.price).toBeGreaterThanOrEqual(shop[i - 1]!.price);
  });

  it("the first patterns keep their places, because saved lockers store a pattern by its place", () => {
    expect(PATTERNS.slice(0, 3).map((pattern) => pattern.name)).toEqual(["Digital Woodland", "Classic Woodland", "Desert Camo"]);
  });

  it("buying a pattern once lets it be worn as a top, bottoms, a glove and a ball", () => {
    const bought = buy(newLocker(), 5000, "pat-7", 0);
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;
    expect(bought.rep).toBe(5000 - PATTERN_PRICE[PATTERNS[7]!.rarity]);
    const locker = bought.locker;
    expect(wardrobe("top", locker.owned).map((item) => item.id)).toEqual(expect.arrayContaining(["pat-7-top", "pat-7-long"]));
    expect(wardrobe("bottom", locker.owned).map((item) => item.id)).toEqual(expect.arrayContaining(["pat-7-shorts", "pat-7-trousers"]));
    expect(wardrobe("ball", locker.owned).map((item) => item.id)).toContain("pat-7-ball");
    expect(wardrobe("chain", locker.owned).some((item) => item.id.startsWith("pat-"))).toBe(false);
    const worn = equip(equip(locker, "pat-7-ball"), "pat-7-shorts");
    expect(worn.equipped.ball).toBe("pat-7-ball");
    expect(ballTile(worn.equipped)).toBe(7);
    expect(ballColor(worn.equipped)).toBe("#ffffff");
    // The save survives being read back.
    expect(repairLocker(JSON.parse(JSON.stringify(worn))).equipped.bottom).toBe("pat-7-shorts");
  });

  it("nothing from a pattern can be worn, or bought piecemeal, without the pattern", () => {
    const locker = newLocker();
    expect(owns(locker.owned, "pat-7-top")).toBe(false);
    expect(equip(locker, "pat-7-top").equipped.top).toBe(STARTER.top);
    expect(buy(locker, 99_999, "pat-7-top", 0)).toEqual({ ok: false, reason: "unknown" });
    expect(equip({ ...locker, owned: [...locker.owned, "pat-7"] }, "pat-7").equipped.top).toBe(STARTER.top);
    expect(itemById("pat-99999")).toBeUndefined();
    expect(itemById("pat-7-hat")).toBeUndefined();
  });

  it("prints the pattern's own pixels where the garment covers", () => {
    // A two-tile-wide atlas would do, but the real layout is used: one row, the tile for pattern 1 painted solid green.
    const tile = 2;
    const width = PATTERN_COLUMNS * tile;
    const data = new Uint8ClampedArray(width * tile * 4);
    for (let y = 0; y < tile; y++) for (let x = tile; x < tile * 2; x++) data.set([0, 200, 0, 255], (y * width + x) * 4);
    const base = new Uint8ClampedArray([180, 185, 195, 255, 10, 10, 10, 255, 0, 0, 0, 255, 0, 0, 0, 255]);
    const regions = new Uint8ClampedArray(2 * 1 * 4);
    regions.set([128, Math.round((1.2 / 1.85) * 255), 128, 255], 0);
    regions.set([40, 128, 128, 255], 4);
    const painted = paintBody(base, 2, regions, 1, { ...STARTER, top: "pat-1-top" }, { data, width, tile });
    expect(painted[1]).toBeGreaterThan(painted[0]! + 100);
    expect(painted[1]).toBeGreaterThan(painted[2]! + 100);
  });
});

describe("gear", () => {
  it("every model has a locker item in its slot, and the three new slots can be emptied", () => {
    for (const slot of ["hat", "eyewear", "chain", "bag"] as const) {
      expect(itemById(`${slot}-none`)?.price).toBe(0);
      expect(itemsIn(slot).length).toBeGreaterThan(1);
    }
    expect(itemsIn("shoes").some((item) => item.gear !== undefined)).toBe(true);
    expect(newLocker().equipped.hat).toBe("hat-none");
  });

  it("an older save without the new slots is given empty ones", () => {
    const old = { owned: [], equipped: { top: "top-white-polo" }, lineColor: "#b44dff" };
    const locker = repairLocker(old);
    expect(locker.equipped.hat).toBe("hat-none");
    expect(locker.equipped.chain).toBe("chain-none");
    expect(locker.equipped.top).toBe("top-white-polo");
  });

  it("what is worn is reported as model keys, one per slot at most", () => {
    const locker = equip(equip({ ...newLocker(), owned: [...newLocker().owned, "hat-cap", "shoes-shoegolf"] }, "hat-cap"), "shoes-shoegolf");
    expect(wornGear(locker.equipped).sort()).toEqual(["cap", "shoegolf"]);
    expect(wornGear(STARTER)).toEqual([]);
  });

  it("a bought pattern can be printed on a cap, hats and golf shoes", () => {
    const owned = [...newLocker().owned, "pat-7"];
    expect(wardrobe("hat", owned).map((item) => item.id)).toEqual(expect.arrayContaining(["pat-7-cap", "pat-7-bucket", "pat-7-visor", "pat-7-beret"]));
    expect(wardrobe("shoes", owned).map((item) => item.id)).toContain("pat-7-kicks");
    expect(owns(owned, "pat-7-cap")).toBe(true);
    expect(owns(newLocker().owned, "pat-7-cap")).toBe(false);
    const locker = equip(equip({ ...newLocker(), owned }, "pat-7-cap"), "pat-7-kicks");
    expect(wornGear(locker.equipped).sort()).toEqual(["cap#7", "shoegolf#7"]);
  });

  it("a golfer is one of five men or four women, all free; an old save without the choice is the first", () => {
    expect(STARTER.body).toBe("body-him");
    expect(wardrobe("body", newLocker().owned).map((item) => item.id)).toEqual(["body-him", "body-him-2", "body-him-3", "body-him-4", "body-him-5", "body-her", "body-her-2", "body-her-3", "body-her-4"]);
    expect(equip(newLocker(), "body-him-3").equipped.body).toBe("body-him-3");
    expect(equip(newLocker(), "body-her").equipped.body).toBe("body-her");
    expect(repairLocker({ owned: [], equipped: { top: "top-none" } }).equipped.body).toBe("body-him");
    expect(wornGear(equip(newLocker(), "body-her").equipped)).toEqual([]);
  });
});

describe("cup light", () => {
  it("matches the aim line by default, and can be its own colour or cycle", () => {
    const look = { ...STARTER };
    expect(cupLight(look, "#123456")).toBe(lineColor(look, "#123456"));
    expect(cupLight({ ...look, light: "light-cyan" }, "#123456")).toBe("#3af2ff");
    expect(cupLight({ ...look, light: "light-rainbow" }, "#123456")).toBe("rainbow");
    // A saved locker from before the cup light gets the free, matching one.
    expect(repairLocker({ owned: [], equipped: { line: "line-gold" } }).equipped.light).toBe("light-match");
  });
});
