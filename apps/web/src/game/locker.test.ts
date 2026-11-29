import { describe, expect, it } from "vitest";
import { ITEMS, SLOTS, STARTER, buy, equip, itemsIn, newLocker, paintBody, repairLocker } from "./locker";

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
    const first = buy(newLocker(), 500, "top-hoops");
    expect(first.ok && first.rep).toBe(200);
    if (!first.ok) return;
    expect(buy(first.locker, 200, "top-hoops")).toEqual({ ok: false, reason: "owned" });
  });

  it("will not sell what the player cannot afford", () => {
    expect(buy(newLocker(), 299, "top-hoops")).toEqual({ ok: false, reason: "short", short: 1 });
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
