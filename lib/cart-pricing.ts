import "server-only";
import { db } from "@/lib/db";
import { bestDiscountFor, type DiscountWithItems } from "@/lib/discounts";
import { moneyToNumber, roundMoney } from "@/lib/money";

export type CartRequestLine = { itemId: string; quantity: number };

export type CartPricedLine = {
  itemId: string;
  name: string;
  sku: string;
  slug: string;
  kind: "PRODUCT" | "SERVICE";
  quantity: number;
  unitPrice: number;
  originalUnitPrice: number;
  discount: number;
  discountLabel: string | null;
  lineTotal: number;
  imageUrl: string | null;
  inStock: boolean;
  stock: number;
  hasInventory: boolean;
  availableAtLocation: boolean;
};

export type CartPricing = {
  lines: CartPricedLine[];
  subtotal: number;
  discount: number;
  total: number;
  warnings: string[];
};

async function activeDiscountGroups(): Promise<DiscountWithItems[]> {
  const now = new Date();
  return db.discountGroup.findMany({
    where: {
      isActive: true,
      OR: [{ startsAt: null }, { startsAt: { lte: now } }],
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
    include: { items: true },
    orderBy: { priority: "desc" },
  });
}

export async function priceCart(
  lines: CartRequestLine[],
  locationId?: string | null,
): Promise<CartPricing> {
  const warnings: string[] = [];
  const clean = lines
    .filter((line) => line.itemId && Number.isFinite(line.quantity))
    .map((line) => ({
      itemId: line.itemId,
      quantity: Math.max(1, Math.min(999, Math.trunc(line.quantity))),
    }));

  if (clean.length === 0) {
    return { lines: [], subtotal: 0, discount: 0, total: 0, warnings };
  }

  const [items, groups] = await Promise.all([
    db.catalogItem.findMany({
      where: { id: { in: clean.map((line) => line.itemId) }, isActive: true },
      include: {
        images: { orderBy: { sortOrder: "asc" }, take: 1 },
        inventory: {
          where: locationId ? { locationId } : { location: { isActive: true } },
        },
        locations: locationId
          ? { where: { locationId } }
          : { where: { location: { isActive: true } } },
      },
    }),
    activeDiscountGroups(),
  ]);

  const itemMap = new Map(items.map((item) => [item.id, item]));
  const priced: CartPricedLine[] = [];
  let subtotal = 0;
  let discountTotal = 0;

  for (const line of clean) {
    const item = itemMap.get(line.itemId);
    if (!item) {
      warnings.push("Un producto de tu pedido ya no está disponible y fue quitado.");
      continue;
    }

    const locationEntry = locationId
      ? item.locations.find((entry) => entry.locationId === locationId)
      : null;
    const effectivePrice = moneyToNumber(locationEntry?.priceOverride ?? item.price);

    // Public cart (no location): global availability across active locations.
    // Location cart (sales): respect that location's availability flag.
    const availableAtLocation = locationId
      ? !locationEntry || locationEntry.isAvailable
      : true;

    const stock = item.inventory.reduce((sum, entry) => sum + entry.quantity, 0);
    const inStock =
      item.kind === "SERVICE" ? true : availableAtLocation && stock >= line.quantity;
    if (item.kind === "PRODUCT" && !inStock) {
      warnings.push(
        `${item.name}: pediste ${line.quantity} y hay ${Math.max(0, stock)} disponible(s).`,
      );
    }

    const discount = bestDiscountFor(item.id, effectivePrice, line.quantity, groups);
    const unitDiscount = discount?.amount ?? 0;
    const unitPrice = Math.max(0, moneyToNumber(roundMoney(effectivePrice - unitDiscount)));
    const lineDiscount = moneyToNumber(roundMoney(unitDiscount * line.quantity));
    const lineTotal = moneyToNumber(roundMoney(unitPrice * line.quantity));

    subtotal = moneyToNumber(roundMoney(subtotal + effectivePrice * line.quantity));
    discountTotal = moneyToNumber(roundMoney(discountTotal + lineDiscount));

    priced.push({
      itemId: item.id,
      name: item.name,
      sku: item.sku,
      slug: item.slug,
      kind: item.kind,
      quantity: line.quantity,
      unitPrice,
      originalUnitPrice: moneyToNumber(roundMoney(effectivePrice)),
      discount: lineDiscount,
      discountLabel: discount
        ? `${discount.name} (-${discount.type === "PERCENT" ? `${discount.value}%` : "monto fijo"})`
        : null,
      lineTotal,
      imageUrl: item.images[0]?.url ?? null,
      inStock,
      stock,
      hasInventory: item.inventory.length > 0,
      availableAtLocation,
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
