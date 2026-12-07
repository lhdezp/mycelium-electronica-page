import type { DiscountType, CatalogItem, DiscountGroup, DiscountGroupItem } from "@prisma/client";
import { moneyToNumber, percentOf, roundMoney } from "@/lib/money";

export type DiscountWithItems = DiscountGroup & {
  items: (DiscountGroupItem & { item?: CatalogItem })[];
};

export type EffectiveDiscount = {
  groupId: string;
  name: string;
  type: DiscountType;
  value: number;
  priority: number;
  stackable: boolean;
  amount: number;
};

function isVigente(discount: Pick<DiscountGroup, "startsAt" | "endsAt" | "isActive">, now: Date) {
  if (!discount.isActive) return false;
  if (discount.startsAt && discount.startsAt > now) return false;
  if (discount.endsAt && discount.endsAt < now) return false;
  return true;
}

export function calculateDiscountAmount(
  price: number,
  discount: Pick<DiscountGroup, "type" | "value">,
) {
  const safePrice = Math.max(0, moneyToNumber(price));
  if (discount.type === "PERCENT") {
    const pct = Math.max(0, Math.min(100, moneyToNumber(discount.value)));
    return moneyToNumber(percentOf(safePrice, pct));
  }
  const fixed = Math.max(0, moneyToNumber(discount.value));
  return Math.min(safePrice, moneyToNumber(roundMoney(fixed)));
}

export function bestDiscountFor(
  itemId: string,
  price: number,
  quantity: number,
  groups: DiscountWithItems[],
  now = new Date(),
): EffectiveDiscount | null {
  const candidates = groups
    .filter(
      (group) =>
        isVigente(group, now) &&
        quantity >= group.minQuantity &&
        group.items.some((entry) => entry.itemId === itemId),
    )
    .map<EffectiveDiscount>((group) => ({
      groupId: group.id,
      name: group.name,
      type: group.type,
      value: moneyToNumber(group.value),
      priority: group.priority,
      stackable: group.stackable,
      amount: calculateDiscountAmount(price, group),
    }))
    .sort((a, b) => {
      if (b.amount !== a.amount) return b.amount - a.amount;
      return b.priority - a.priority;
    });

  if (!candidates.length) return null;

  const best = candidates[0];
  const stackable = candidates.filter((candidate) => candidate.stackable);
  if (best.stackable && stackable.length > 1) {
    const total = stackable.reduce((sum, candidate) => sum + candidate.amount, 0);
    return {
      ...best,
      amount: Math.min(moneyToNumber(price), moneyToNumber(roundMoney(total))),
      name: `${stackable.map((candidate) => candidate.name).join(" + ")}`,
    };
  }

  return best;
}

export function itemDiscounts(
  itemId: string,
  price: number,
  groups: DiscountWithItems[],
) {
  return groups
    .filter((group) => group.items.some((entry) => entry.itemId === itemId))
    .map((group) => ({
      group,
      preview: calculateDiscountAmount(price, group),
    }));
}
