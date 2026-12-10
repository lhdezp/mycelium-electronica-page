import { z } from "zod";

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

export const agentProposalSchema = z.object({
  summary: z.string().min(3).max(400),
  changes: z.array(agentActionSchema).min(1).max(MAX_AGENT_OPERATIONS),
});

export type AgentProposal = z.infer<typeof agentProposalSchema>;

// En un turno de chat el agente puede responder una consulta sin proponer
// cambios. La ruta convierte una lista vacía en `proposal: null`.
export const agentTurnProposalSchema = agentProposalSchema.extend({
  summary: z.string().max(400),
  changes: z.array(agentActionSchema).max(MAX_AGENT_OPERATIONS),
});

export const agentTurnSchema = z.object({
  reply: z
    .string()
    .min(1)
    .max(2000)
    .describe(
      "Respuesta en español neutro para el chat. Si solo consultas o respondes una pregunta, aquí va la respuesta completa. Si propones cambios, resume qué entendiste y qué propones. No incluyas JSON ni detalles técnicos.",
    ),
  proposal: agentTurnProposalSchema.describe(
    "Bloque de cambios del turno. Si solo consultas o respondes una pregunta, devuelve changes vacío. Si propones cambios, inclúyelos aquí.",
  ),
});

export type AgentTurn = z.infer<typeof agentTurnSchema>;

function operationKey(operation: AgentOperation) {
  const payload = Object.entries(operation.payload as Record<string, unknown>)
    .filter(([, value]) => value !== undefined)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}:${JSON.stringify(value)}`)
    .join("|");
  return `${operation.action}|${payload}`;
}

export function normalizeProposalPayload(raw: unknown): AgentProposal {
  const record = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const normalized: Record<string, unknown> = record as Record<string, unknown>;
  if (!Array.isArray(normalized.changes)) {
    normalized.changes = [
      {
        action: String(normalized.action ?? "UPDATE_SETTINGS"),
        summary: String(normalized.summary ?? "Cambio sugerido por el agente"),
        payload: normalized.payload ?? normalized,
      },
    ];
    normalized.summary =
      typeof normalized.summary === "string"
        ? normalized.summary
        : "Cambio sugerido por el agente";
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

  // Solo se descartan operaciones idénticas. Las operaciones secuenciales
  // sobre la misma entidad se conservan y se aplican en orden.
  const seen = new Set<string>();
  const deduplicated = changes.filter((operation) => {
    const key = operationKey(operation as AgentOperation);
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
