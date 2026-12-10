import "server-only";
import { Prisma } from "@prisma/client";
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
export type AgentOperation = AgentAction;

export const MAX_AGENT_OPERATIONS = 10;

export const agentProposalSchema = z
  .object({
    summary: z.string().min(3).max(400),
    changes: z.array(agentActionSchema).min(1).max(MAX_AGENT_OPERATIONS),
  })
  .superRefine((value, context) => {
    const seen = new Set<string>();
    value.changes.forEach((operation, index) => {
      const key = [
        operation.action,
        "itemId" in operation.payload ? operation.payload.itemId : undefined,
        "categoryId" in operation.payload ? operation.payload.categoryId : undefined,
        "discountId" in operation.payload ? operation.payload.discountId : undefined,
        "name" in operation.payload ? operation.payload.name : undefined,
      ].join("|");
      if (seen.has(key)) {
        context.addIssue({
          code: "custom",
          path: ["changes", index],
          message: "Operaciones duplicadas en el lote.",
        });
      }
      seen.add(key);
    });
  });

export type AgentProposal = z.infer<typeof agentProposalSchema>;

export const agentTurnSchema = z.object({
  reply: z
    .string()
    .min(1)
    .max(1200)
    .describe(
      "Respuesta breve en español neutro para el chat: qué entendiste y qué propones. No incluyas JSON ni detalles técnicos.",
    ),
  proposal: agentProposalSchema,
});

export type AgentTurn = z.infer<typeof agentTurnSchema>;

function operationKey(operation: AgentOperation) {
  const payload = operation.payload;
  return [
    operation.action,
    "itemId" in payload ? payload.itemId : undefined,
    "categoryId" in payload ? payload.categoryId : undefined,
    "discountId" in payload ? payload.discountId : undefined,
    "name" in payload ? payload.name : undefined,
  ]
    .filter((value) => value !== undefined)
    .join("|");
}

export function normalizeProposalPayload(raw: Prisma.JsonValue | null): AgentProposal {
  const record = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const normalized: Record<string, unknown> = record as Record<string, unknown>;
  if (!Array.isArray(normalized.changes)) {
    const legacy =
      record.action !== undefined || record.payload !== undefined
        ? normalized
        : normalized;
    normalized.changes = [
      {
        action: String(legacy.action ?? "UPDATE_SETTINGS"),
        summary: String(legacy.summary ?? "Cambio sugerido por el agente"),
        payload: legacy.payload ?? legacy,
      },
    ];
    normalized.summary =
      typeof legacy.summary === "string" ? legacy.summary : "Cambio sugerido por el agente";
  }

  const changes = (normalized.changes as unknown[])
    .filter((entry): entry is AgentOperation =>
      typeof entry === "object" && entry !== null && "action" in entry,
    )
    .map((operation) => {
      const action = String(operation.action);
      const payload = (typeof operation.payload === "object" && operation.payload !== null
        ? operation.payload
        : {}) as AgentOperation["payload"];
      const summary =
        typeof operation.summary === "string"
          ? operation.summary
          : "Cambio sugerido por el agente";
      return {
        action: action as AgentOperation["action"],
        summary,
        payload,
      };
    });

  const seen = new Set<string>();
  const deduplicated = changes.filter((operation) => {
    const key = operationKey(operation);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (deduplicated.length === 0) {
    return {
      summary: String(normalized.summary ?? "Cambio sugerido por el agente"),
      changes: [
        {
          action: "UPDATE_SETTINGS",
          summary: "Cambio sugerido por el agente",
          payload: {},
        },
      ],
    };
  }

  return agentProposalSchema.parse({
    summary: String(normalized.summary ?? "Cambio sugerido por el agente"),
    changes: deduplicated.slice(0, MAX_AGENT_OPERATIONS),
  });
}

export function describeProposal(proposal: AgentProposal) {
  const labels: Record<string, string> = {
    CREATE_ITEM: "Crear ítem",
    UPDATE_ITEM: "Editar ítem",
    CREATE_CATEGORY: "Crear categoría",
    UPDATE_CATEGORY: "Editar categoría",
    CREATE_DISCOUNT: "Crear descuento",
    UPDATE_DISCOUNT: "Editar descuento",
    SET_STOCK: "Ajustar stock",
    UPDATE_SETTINGS: "Actualizar ajustes",
  };

  const details = proposal.changes.map((operation) => {
    const payload = operation.payload as Record<string, unknown>;
    const target =
      payload.name ?? payload.itemId ?? payload.categoryId ?? payload.discountId ?? "";
    return {
      action: operation.action,
      label: labels[operation.action] ?? operation.action,
      target: typeof target === "string" ? target : "",
      summary: operation.summary,
    };
  });

  return {
    label:
      details.length === 1
        ? details[0].label
        : `${details.length} cambios`,
    details,
  };
}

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
