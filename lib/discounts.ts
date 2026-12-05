import type { DiscountType } from "@prisma/client";
import type { CatalogItem, DiscountGroup, DiscountGroupItem } from "@prisma/client";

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
  amountCents: number;
};

function isVigente(discount: Pick<DiscountGroup, "startsAt" | "endsAt" | "isActive">, now: Date) {
  if (!discount.isActive) return false;
  if (discount.startsAt && discount.startsAt > now) return false;
  if (discount.endsAt && discount.endsAt < now) return false;
  return true;
}

export function calculateDiscountAmount(
  priceCents: number,
  discount: Pick<DiscountGroup, "type" | "value">,
) {
  if (discount.type === "PERCENT") {
    return Math.round((priceCents * Math.max(0, Math.min(100, discount.value))) / 100);
  }
  return Math.max(0, Math.min(priceCents, discount.value));
}

export function bestDiscountFor(
  itemId: string,
  priceCents: number,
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
      value: group.value,
      priority: group.priority,
      stackable: group.stackable,
      amountCents: calculateDiscountAmount(priceCents, group),
    }))
    .sort((a, b) => {
      if (b.amountCents !== a.amountCents) return b.amountCents - a.amountCents;
      return b.priority - a.priority;
    });

  if (!candidates.length) return null;

  const best = candidates[0];
  const stackable = candidates.filter((candidate) => candidate.stackable);
  if (best.stackable && stackable.length > 1) {
    const total = stackable.reduce((sum, candidate) => sum + candidate.amountCents, 0);
    return {
      ...best,
      amountCents: Math.min(total, priceCents),
      name: `${stackable.map((candidate) => candidate.name).join(" + ")}`,
    };
  }

  return best;
}

export function itemDiscounts(
  itemId: string,
  priceCents: number,
  groups: DiscountWithItems[],
) {
  return groups
    .filter((group) => group.items.some((entry) => entry.itemId === itemId))
    .map((group) => ({
      group,
      preview: calculateDiscountAmount(priceCents, group),
    }));
}
