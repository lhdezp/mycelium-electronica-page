import { describe, expect, it } from "vitest";
import { bestDiscountFor, calculateDiscountAmount, type DiscountWithItems } from "@/lib/discounts";

function group(overrides: Partial<DiscountWithItems> = {}): DiscountWithItems {
  return {
    id: "group-1",
    name: "Descuento",
    description: null,
    type: "PERCENT",
    value: 10,
    minQuantity: 1,
    stackable: false,
    priority: 0,
    isActive: true,
    startsAt: null,
    endsAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    items: [{ id: "di-1", groupId: "group-1", itemId: "item-1" }],
    ...overrides,
  } as unknown as DiscountWithItems;
}

describe("calculateDiscountAmount", () => {
  it("calculates percentages and fixed amounts", () => {
    expect(calculateDiscountAmount(1000, { type: "PERCENT", value: 15 })).toBe(150);
    expect(calculateDiscountAmount(1000, { type: "FIXED", value: 250 })).toBe(250);
  });

  it("never exceeds the price or the percentage bounds", () => {
    expect(calculateDiscountAmount(1000, { type: "PERCENT", value: 200 })).toBe(1000);
    expect(calculateDiscountAmount(1000, { type: "FIXED", value: 5000 })).toBe(1000);
    expect(calculateDiscountAmount(1000, { type: "PERCENT", value: -10 })).toBe(0);
  });
});

describe("bestDiscountFor", () => {
  it("returns null when the item is not part of any group", () => {
    expect(bestDiscountFor("other-item", 1000, 1, [group()])).toBeNull();
  });

  it("respects minQuantity", () => {
    const discounted = group({ minQuantity: 3 });
    expect(bestDiscountFor("item-1", 1000, 2, [discounted])).toBeNull();
    expect(bestDiscountFor("item-1", 1000, 3, [discounted])?.amountCents).toBe(100);
  });

  it("ignores inactive and expired groups", () => {
    const now = new Date("2026-12-06T12:00:00Z");
    expect(bestDiscountFor("item-1", 1000, 1, [group({ isActive: false })], now)).toBeNull();
    expect(
      bestDiscountFor("item-1", 1000, 1, [group({ endsAt: new Date("2026-12-05T00:00:00Z") })], now),
    ).toBeNull();
  });

  it("picks the biggest discount by priority then amount", () => {
    const small = group({ id: "a", value: 5, priority: 1 });
    const big = group({ id: "b", value: 20, priority: 2 });
    expect(bestDiscountFor("item-1", 1000, 1, [small, big])?.groupId).toBe("b");
  });
});
