import "server-only";
import { db } from "@/lib/db";

export async function buildAgentContext() {
  const [items, categories, locations, discounts, settings] = await Promise.all([
    db.catalogItem.findMany({
      include: { category: true, inventory: true },
      orderBy: { name: "asc" },
      take: 120,
    }),
    db.category.findMany({ orderBy: { name: "asc" } }),
    db.location.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    db.discountGroup.findMany({
      include: { items: true },
      orderBy: { priority: "desc" },
      take: 40,
    }),
    db.businessSettings.findUnique({ where: { id: "singleton" } }),
  ]);

  const lines: string[] = [];

  lines.push("CATEGORÍAS:");
  for (const category of categories) {
    lines.push(`- id=${category.id} · ${category.name} · activa=${category.isActive}`);
  }

  lines.push("", "ÍTEMS:");
  for (const item of items) {
    const stock = item.inventory.reduce((total, row) => total + row.quantity, 0);
    const lowStock = item.inventory.some((row) => row.quantity <= row.minQuantity);
    lines.push(
      `- id=${item.id} · ${item.name} · ${item.kind} · SKU ${item.sku} · categoría ${item.category?.name ?? "sin categoría"} · precio ${item.price} pesos · stock ${stock}${lowStock ? " (bajo)" : ""} · activo=${item.isActive} · destacado=${item.isFeatured}`,
    );
  }

  lines.push("", "SEDES:");
  for (const location of locations) {
    lines.push(`- id=${location.id} · ${location.name}`);
  }

  lines.push("", "DESCUENTOS:");
  for (const discount of discounts) {
    lines.push(
      `- id=${discount.id} · ${discount.name} · ${discount.type} ${discount.value} · activo=${discount.isActive} · ítems=${discount.items
        .map((entry) => entry.itemId)
        .join(",")}`,
    );
  }

  lines.push("", "AJUSTES:");
  if (settings) {
    lines.push(
      `- businessName=${settings.businessName} · tagline=${settings.tagline} · whatsapp=${settings.whatsapp ?? ""} · email=${settings.email ?? ""}`,
    );
  }

  return lines.join("\n");
}
