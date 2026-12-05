import "server-only";
import { db } from "@/lib/db";
import { bestDiscountFor, type DiscountWithItems } from "@/lib/discounts";

export type CartRequestLine = { itemId: string; quantity: number };

export type CartPricedLine = {
  itemId: string;
  name: string;
  slug: string;
  kind: "PRODUCT" | "SERVICE";
  quantity: number;
  unitPriceCents: number;
  originalUnitPriceCents: number;
  discountCents: number;
  discountLabel: string | null;
  lineTotalCents: number;
  imageUrl: string | null;
  inStock: boolean;
};

export type CartPricing = {
  lines: CartPricedLine[];
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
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

export async function priceCart(lines: CartRequestLine[]): Promise<CartPricing> {
  const warnings: string[] = [];
  const clean = lines
    .filter((line) => line.itemId && Number.isFinite(line.quantity))
    .map((line) => ({
      itemId: line.itemId,
      quantity: Math.max(1, Math.min(999, Math.trunc(line.quantity))),
    }));

  if (clean.length === 0) {
    return { lines: [], subtotalCents: 0, discountCents: 0, totalCents: 0, warnings };
  }

  const [items, groups] = await Promise.all([
    db.catalogItem.findMany({
      where: { id: { in: clean.map((line) => line.itemId) }, isActive: true },
      include: {
        images: { orderBy: { sortOrder: "asc" }, take: 1 },
        inventory: { where: { location: { isActive: true } } },
      },
    }),
    activeDiscountGroups(),
  ]);

  const itemMap = new Map(items.map((item) => [item.id, item]));
  const priced: CartPricedLine[] = [];
  let subtotalCents = 0;
  let discountCents = 0;

  for (const line of clean) {
    const item = itemMap.get(line.itemId);
    if (!item) {
      warnings.push("Un producto de tu pedido ya no está disponible y fue quitado.");
      continue;
    }

    const stock = item.inventory.reduce((sum, entry) => sum + entry.quantity, 0);
    const inStock = item.kind === "SERVICE" ? true : stock >= line.quantity;
    if (item.kind === "PRODUCT" && !inStock) {
      warnings.push(
        `${item.name}: pediste ${line.quantity} y hay ${Math.max(0, stock)} disponibles.`,
      );
    }

    const discount = bestDiscountFor(item.id, item.priceCents, line.quantity, groups);
    const unitPrice = Math.max(0, item.priceCents - (discount?.amountCents ?? 0));
    const lineDiscount = (discount?.amountCents ?? 0) * line.quantity;
    const lineTotal = unitPrice * line.quantity;

    subtotalCents += item.priceCents * line.quantity;
    discountCents += lineDiscount;

    priced.push({
      itemId: item.id,
      name: item.name,
      slug: item.slug,
      kind: item.kind,
      quantity: line.quantity,
      unitPriceCents: unitPrice,
      originalUnitPriceCents: item.priceCents,
      discountCents: lineDiscount,
      discountLabel: discount
        ? `${discount.name} (-${
            discount.type === "PERCENT" ? `${discount.value}%` : "monto fijo"
          })`
        : null,
      lineTotalCents: lineTotal,
      imageUrl: item.images[0]?.url ?? null,
      inStock,
    });
  }

  return {
    lines: priced,
    subtotalCents,
    discountCents,
    totalCents: Math.max(0, subtotalCents - discountCents),
    warnings,
  };
}
