"use client";

import { moneyToNumber, percentOf, roundMoney } from "@/lib/money";
import type {
  CachedCatalogItem,
  CachedDiscount,
  CachedInventory,
  CachedPrice,
} from "@/lib/offline/db";

export type OfflineCartLine = { itemId: string; quantity: number };

export type OfflinePricedLine = {
  itemId: string;
  quantity: number;
  unitPrice: number;
  originalUnitPrice: number;
  discount: number;
  discountLabel: string | null;
  lineTotal: number;
  stock: number;
  inStock: boolean;
};

function isVigente(discount: CachedDiscount, now: number) {
  if (!discount.isActive) return false;
  if (discount.startsAt != null && discount.startsAt > now) return false;
  if (discount.endsAt != null && discount.endsAt < now) return false;
  return true;
}

function discountAmount(price: number, discount: CachedDiscount) {
  const safePrice = Math.max(0, moneyToNumber(price));
  if (discount.type === "PERCENT") {
    return moneyToNumber(
      percentOf(safePrice, Math.max(0, Math.min(100, discount.value))),
    );
  }
  return Math.min(safePrice, moneyToNumber(roundMoney(discount.value)));
}

function bestDiscount(
  itemId: string,
  price: number,
  quantity: number,
  discounts: CachedDiscount[],
  now: number,
) {
  const candidates = discounts
    .filter(
      (discount) =>
        isVigente(discount, now) &&
        quantity >= discount.minQuantity &&
        discount.itemIds.includes(itemId),
    )
    .map((discount) => ({ discount, amount: discountAmount(price, discount) }))
    .sort((a, b) => {
      if (b.amount !== a.amount) return b.amount - a.amount;
      return b.discount.priority - a.discount.priority;
    });

  if (candidates.length === 0) return null;

  const best = candidates[0];
  const stackable = candidates.filter((candidate) => candidate.discount.stackable);
  if (best.discount.stackable && stackable.length > 1) {
    const total = stackable.reduce((sum, candidate) => sum + candidate.amount, 0);
    return {
      amount: Math.min(price, moneyToNumber(roundMoney(total))),
      label: stackable.map((candidate) => candidate.discount.name).join(" + "),
    };
  }

  return { amount: best.amount, label: best.discount.name };
}

/**
 * Mirrors the server-side `priceCart` for cached data so the offline ticket
 * shows the same totals. The server still recomputes everything on sync, so a
 * stale cache can never change what is actually charged.
 */
export function priceOfflineSale(
  lines: OfflineCartLine[],
  locationId: string,
  catalog: Map<string, CachedCatalogItem>,
  inventory: Map<string, CachedInventory>,
  prices: Map<string, CachedPrice>,
  discounts: CachedDiscount[],
  now = Date.now(),
) {
  const priced: OfflinePricedLine[] = [];
  const warnings: string[] = [];
  let subtotal = 0;
  let discountTotal = 0;

  for (const line of lines) {
    const item = catalog.get(line.itemId);
    if (!item) {
      warnings.push("Un ítem ya no está en el catálogo y fue quitado.");
      continue;
    }

    const priceEntry = prices.get(`${locationId}:${line.itemId}`);
    const effectivePrice = moneyToNumber(priceEntry?.price ?? item.price);
    const stockEntry = inventory.get(`${locationId}:${line.itemId}`);
    const stock = stockEntry?.quantity ?? 0;
    const available = priceEntry?.isAvailable ?? true;
    const inStock = item.kind === "SERVICE" ? true : available && stock >= line.quantity;
    if (item.kind === "PRODUCT" && !inStock) {
      warnings.push(`${item.name}: pediste ${line.quantity} y hay ${Math.max(0, stock)}.`);
    }

    const discount = bestDiscount(item.id, effectivePrice, line.quantity, discounts, now);
    const unitDiscount = discount?.amount ?? 0;
    const unitPrice = Math.max(0, moneyToNumber(roundMoney(effectivePrice - unitDiscount)));
    const lineDiscount = moneyToNumber(roundMoney(unitDiscount * line.quantity));
    const lineTotal = moneyToNumber(roundMoney(unitPrice * line.quantity));

    subtotal = moneyToNumber(roundMoney(subtotal + effectivePrice * line.quantity));
    discountTotal = moneyToNumber(roundMoney(discountTotal + lineDiscount));

    priced.push({
      itemId: item.id,
      quantity: line.quantity,
      unitPrice,
      originalUnitPrice: effectivePrice,
      discount: lineDiscount,
      discountLabel: discount?.label ?? null,
      lineTotal,
      stock,
      inStock,
    });
  }

  return {
    lines: priced,
    subtotal,
    discount: discountTotal,
    total: Math.max(0, moneyToNumber(roundMoney(subtotal - discountTotal))),
    warnings,
  };
}
