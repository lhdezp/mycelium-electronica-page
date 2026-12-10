import "server-only";
import { db } from "@/lib/db";
import { bestDiscountFor, type DiscountWithItems } from "@/lib/discounts";
import { formatPriceFromCup } from "@/lib/money";

export type CatalogContext = {
  text: string;
  itemCount: number;
};

export async function buildCatalogContext(
  currency = "CUP",
  cupPerUsd = 1,
): Promise<CatalogContext> {
  const now = new Date();
  const [items, groups] = await Promise.all([
    db.catalogItem.findMany({
      where: { isActive: true, category: { isActive: true } },
      include: {
        category: true,
        inventory: { where: { location: { isActive: true } } },
      },
      orderBy: [{ kind: "asc" }, { name: "asc" }],
      take: 120,
    }),
    db.discountGroup.findMany({
      where: {
        isActive: true,
        OR: [{ startsAt: null }, { startsAt: { lte: now } }],
        AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
      },
      include: { items: true },
      orderBy: { priority: "desc" },
    }) as Promise<DiscountWithItems[]>,
  ]);

  const byCategory = new Map<string, string[]>();

  for (const item of items) {
    const stock = item.inventory.reduce((sum, entry) => sum + entry.quantity, 0);
    const discount = bestDiscountFor(item.id, Number(item.price), 1, groups);
    const finalPrice = Math.max(0, Number(item.price) - (discount?.amount ?? 0));
    const availability =
      item.kind === "SERVICE" ? "se coordina una cita" : stock > 0 ? `stock ${stock}` : "sin stock";

    const line = [
      `- ${item.name} (${item.kind === "SERVICE" ? "servicio" : "producto"}, SKU ${item.sku})`,
      `precio ${formatPriceFromCup(finalPrice, currency, cupPerUsd)}`,
      discount ? `con descuento "${discount.name}"` : null,
      item.durationMinutes ? `duración ${item.durationMinutes} min` : null,
      item.warrantyDays ? `garantía ${item.warrantyDays} días` : null,
      availability,
      item.description ? `descripción: ${item.description.slice(0, 180)}` : null,
    ]
      .filter(Boolean)
      .join(" · ");

    const categoryName = item.category?.name ?? "Sin categoría";
    const list = byCategory.get(categoryName) ?? [];
    list.push(line);
    byCategory.set(categoryName, list);
  }

  const text = Array.from(byCategory.entries())
    .map(([category, lines]) => `### ${category}\n${lines.join("\n")}`)
    .join("\n\n");

  return { text, itemCount: items.length };
}
