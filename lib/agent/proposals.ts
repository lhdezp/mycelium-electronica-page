import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";

export const agentActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_ITEM"),
    summary: z.string().min(3).max(300),
    payload: z.object({
      name: z.string().min(2).max(140),
      kind: z.enum(["PRODUCT", "SERVICE"]),
      sku: z.string().min(2).max(60),
      categoryName: z.string().min(1),
      description: z.string().max(4000).optional(),
      price: z.number().min(0),
      cost: z.number().min(0).optional(),
      durationMinutes: z.number().int().min(0).optional(),
      warrantyDays: z.number().int().min(0).optional(),
    }),
  }),
  z.object({
    action: z.literal("UPDATE_ITEM"),
    summary: z.string().min(3).max(300),
    payload: z.object({
      itemId: z.string().min(1),
      name: z.string().min(2).max(140).optional(),
      description: z.string().max(4000).optional(),
      price: z.number().min(0).optional(),
      cost: z.number().min(0).optional(),
      isActive: z.boolean().optional(),
      isFeatured: z.boolean().optional(),
      warrantyDays: z.number().int().min(0).optional(),
      durationMinutes: z.number().int().min(0).optional(),
    }),
  }),
  z.object({
    action: z.literal("CREATE_CATEGORY"),
    summary: z.string().min(3).max(300),
    payload: z.object({
      name: z.string().min(2).max(80),
      description: z.string().max(500).optional(),
    }),
  }),
  z.object({
    action: z.literal("UPDATE_CATEGORY"),
    summary: z.string().min(3).max(300),
    payload: z.object({
      categoryId: z.string().min(1),
      name: z.string().min(2).max(80).optional(),
      description: z.string().max(500).optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  z.object({
    action: z.literal("CREATE_DISCOUNT"),
    summary: z.string().min(3).max(300),
    payload: z.object({
      name: z.string().min(2).max(100),
      type: z.enum(["PERCENT", "FIXED"]),
      value: z.number().min(0),
      minQuantity: z.number().int().min(1).optional(),
      itemIds: z.array(z.string()).min(1),
      description: z.string().max(500).optional(),
      stackable: z.boolean().optional(),
      priority: z.number().int().optional(),
    }),
  }),
  z.object({
    action: z.literal("UPDATE_DISCOUNT"),
    summary: z.string().min(3).max(300),
    payload: z.object({
      discountId: z.string().min(1),
      name: z.string().min(2).max(100).optional(),
      type: z.enum(["PERCENT", "FIXED"]).optional(),
      value: z.number().min(0).optional(),
      minQuantity: z.number().int().min(1).optional(),
      isActive: z.boolean().optional(),
      priority: z.number().int().optional(),
      stackable: z.boolean().optional(),
    }),
  }),
  z.object({
    action: z.literal("SET_STOCK"),
    summary: z.string().min(3).max(300),
    payload: z.object({
      locationId: z.string().min(1),
      itemId: z.string().min(1),
      quantity: z.number().int().min(0),
      reason: z.string().max(300).optional(),
    }),
  }),
  z.object({
    action: z.literal("UPDATE_SETTINGS"),
    summary: z.string().min(3).max(300),
    payload: z.object({
      businessName: z.string().min(2).max(120).optional(),
      tagline: z.string().max(200).optional(),
      heroTitle: z.string().max(200).optional(),
      heroSubtitle: z.string().max(300).optional(),
      whatsapp: z.string().max(40).optional(),
      email: z.string().max(120).optional(),
      hours: z.string().max(200).optional(),
      address: z.string().max(200).optional(),
      about: z.string().max(4000).optional(),
    }),
  }),
]);

export type AgentAction = z.infer<typeof agentActionSchema>;

export const agentTurnSchema = z.object({
  reply: z
    .string()
    .min(1)
    .max(1200)
    .describe(
      "Respuesta breve en español neutro para el chat: qué entendiste y qué propones. No incluyas JSON ni detalles técnicos.",
    ),
  proposal: agentActionSchema,
});

export type AgentTurn = z.infer<typeof agentTurnSchema>;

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
    lines.push(
      `- id=${item.id} · ${item.name} · ${item.kind} · SKU ${item.sku} · categoría ${item.category.name} · precio ${item.price} pesos · activo=${item.isActive} · destacado=${item.isFeatured}`,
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
