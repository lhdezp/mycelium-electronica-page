import "server-only";
import { generateText, Output } from "ai";
import { db } from "@/lib/db";
import { adjustStock, initializeItemLocations } from "@/lib/inventory";
import { slugify } from "@/lib/utils";
import { can, canWriteLocation, type CurrentUser } from "@/lib/auth-helpers";
import { agentProposalSchema, type AgentProposal } from "@/lib/agent/proposals";
import { resolveProvider, recordProviderError, recordUsage } from "@/lib/ai/provider";
import { getSettings } from "@/lib/settings";

export type ApplyResult = { ok: true; message: string } | { ok: false; error: string };

export type OperationOutcome =
  | { index: number; ok: true; message: string }
  | { index: number; ok: false; message: string };

export type ApplyProposalResult = {
  ok: boolean;
  message: string;
  failures: OperationOutcome[];
  appliedOperations: AgentProposal["changes"];
};

function permissionFor(action: AgentProposal["changes"][number]["action"]) {
  if (action === "SET_STOCK") return "INVENTORY_WRITE" as const;
  if (action === "UPDATE_SETTINGS") return "SETTINGS_MANAGE" as const;
  return "CATALOG_WRITE" as const;
}

function validateOperation(operation: AgentProposal["changes"][number]): string | null {
  switch (operation.action) {
    case "UPDATE_ITEM":
      return null; // checked in pre-check batch
    case "CREATE_ITEM": {
      if (typeof operation.payload.categoryName !== "string" || !operation.payload.categoryName)
        return "Falta la categoría.";
      return null;
    }
    case "CREATE_CATEGORY":
      return null;
    case "UPDATE_CATEGORY":
      return null;
    case "CREATE_DISCOUNT":
      return Array.isArray(operation.payload.itemIds) && operation.payload.itemIds.length > 0
        ? null
        : "Faltan los ítems del descuento.";
    case "UPDATE_DISCOUNT":
      return null;
    case "SET_STOCK":
      return null;
    default:
      return "Operación no soportada.";
  }
}

async function runOperation(
  operation: AgentProposal["changes"][number],
  user: CurrentUser,
): Promise<{ ok: boolean; message: string }> {
  switch (operation.action) {
    case "CREATE_ITEM": {
      const payload = operation.payload;
      const category = await db.category.findFirst({
        where: { name: { equals: payload.categoryName, mode: "insensitive" } },
      });
      if (!category) return { ok: false, message: `No existe la categoría ${payload.categoryName}.` };

      const sku = payload.sku.toUpperCase();
      const existing = await db.catalogItem.findUnique({ where: { sku } });
      if (existing) return { ok: false, message: `Ya existe el SKU ${sku}.` };

      let slug = slugify(payload.name);
      if (await db.catalogItem.findUnique({ where: { slug } })) {
        slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
      }

      const item = await db.catalogItem.create({
        data: {
          kind: payload.kind,
          name: payload.name,
          slug,
          sku,
          categoryId: category.id,
          description: payload.description ?? null,
          price: payload.price,
          cost: payload.cost ?? 0,
          durationMinutes: payload.durationMinutes ?? null,
          warrantyDays: payload.warrantyDays ?? null,
        },
      });
      await initializeItemLocations(item.id);
      return { ok: true, message: `Ítem creado: ${item.name}.` };
    }

    case "UPDATE_ITEM": {
      const { itemId, ...data } = operation.payload;
      const item = await db.catalogItem.findUnique({ where: { id: itemId } });
      if (!item) return { ok: false, message: "El ítem no existe." };
      await db.catalogItem.update({
        where: { id: itemId },
        data: { ...data, version: { increment: 1 } },
      });
      return { ok: true, message: `Ítem actualizado: ${data.name ?? item.name}.` };
    }

    case "CREATE_CATEGORY": {
      const payload = operation.payload;
      const exists = await db.category.findFirst({
        where: { name: { equals: payload.name, mode: "insensitive" } },
      });
      if (exists) return { ok: false, message: "La categoría ya existe." };
      let slug = slugify(payload.name);
      if (await db.category.findUnique({ where: { slug } })) {
        slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
      }
      const created = await db.category.create({
        data: { name: payload.name, slug, description: payload.description ?? null },
      });
      return { ok: true, message: `Categoría creada: ${created.name}.` };
    }

    case "UPDATE_CATEGORY": {
      const { categoryId, ...data } = operation.payload;
      const category = await db.category.findUnique({ where: { id: categoryId } });
      if (!category) return { ok: false, message: "La categoría no existe." };
      await db.category.update({ where: { id: categoryId }, data });
      return { ok: true, message: `Categoría actualizada: ${data.name ?? category.name}.` };
    }

    case "CREATE_DISCOUNT": {
      const payload = operation.payload;
      const items = await db.catalogItem.findMany({
        where: { id: { in: payload.itemIds } },
        select: { id: true },
      });
      if (items.length === 0) return { ok: false, message: "Los ítems indicados no existen." };

      const created = await db.discountGroup.create({
        data: {
          name: payload.name,
          description: payload.description ?? null,
          type: payload.type,
          value: payload.value,
          minQuantity: payload.minQuantity ?? 1,
          stackable: payload.stackable ?? false,
          priority: payload.priority ?? 0,
          items: { create: items.map((item) => ({ itemId: item.id })) },
        },
      });
      return { ok: true, message: `Descuento creado: ${created.name}` };
    }

    case "UPDATE_DISCOUNT": {
      const { discountId, ...data } = operation.payload;
      const discount = await db.discountGroup.findUnique({ where: { id: discountId } });
      if (!discount) return { ok: false, message: "El descuento no existe." };
      await db.discountGroup.update({ where: { id: discountId }, data });
      return { ok: true, message: `Descuento actualizado: ${data.name ?? discount.name}` };
    }

    case "SET_STOCK": {
      const payload = operation.payload;
      if (!canWriteLocation(user, payload.locationId)) {
        return { ok: false, message: "Sin permiso de escritura en esa sede." };
      }
      const item = await db.catalogItem.findUnique({ where: { id: payload.itemId } });
      if (!item) return { ok: false, message: "El ítem no existe." };

      const result = await adjustStock({
        locationId: payload.locationId,
        itemId: payload.itemId,
        userId: user.id,
        quantity: payload.quantity,
        absolute: true,
        type: "ADJUSTMENT",
        reason: payload.reason ?? "Ajuste solicitado al agente",
      });
      if (!result.ok) return { ok: false, message: "No pudimos ajustar el stock." };
      return { ok: true, message: `Stock de ${item.name} actualizado a ${result.quantity}.` };
    }

    case "UPDATE_SETTINGS": {
      const payload = operation.payload;
      await db.businessSettings.upsert({
        where: { id: "singleton" },
        update: payload,
        create: { id: "singleton", ...payload },
      });
      return { ok: true, message: "Ajustes del negocio actualizados." };
    }

    default:
      return { ok: false, message: "Operación no soportada." };
  }
}

async function preCheckOperations(
  operations: AgentProposal["changes"],
): Promise<OperationOutcome[]> {
  const checks: OperationOutcome[] = [];

  for (let index = 0; index < operations.length; index++) {
    const operation = operations[index];

    let problem = validateOperation(operation);

    if (!problem) {
      switch (operation.action) {
        case "UPDATE_ITEM":
        case "SET_STOCK": {
          const item = await db.catalogItem.findUnique({
            where: { id: operation.payload.itemId },
            select: { id: true, name: true },
          });
          if (!item) problem = `El ítem ${operation.payload.itemId} no existe.`;
          break;
        }
        case "UPDATE_CATEGORY": {
          const category = await db.category.findUnique({
            where: { id: operation.payload.categoryId },
            select: { id: true, name: true },
          });
          if (!category) problem = `La categoría ${operation.payload.categoryId} no existe.`;
          break;
        }
        case "UPDATE_DISCOUNT": {
          const discount = await db.discountGroup.findUnique({
            where: { id: operation.payload.discountId },
            select: { id: true, name: true },
          });
          if (!discount) problem = `El descuento ${operation.payload.discountId} no existe.`;
          break;
        }
        case "CREATE_ITEM": {
          const category = await db.category.findFirst({
            where: { name: { equals: operation.payload.categoryName, mode: "insensitive" } },
            select: { id: true },
          });
          if (!category)
            problem = `No existe la categoría ${operation.payload.categoryName}.`;
          else {
            const sku = await db.catalogItem.findUnique({
              where: { sku: operation.payload.sku.toUpperCase() },
              select: { id: true },
            });
            if (sku) problem = `Ya existe el SKU ${operation.payload.sku}.`;
          }
          break;
        }
        case "CREATE_CATEGORY": {
          const exists = await db.category.findFirst({
            where: { name: { equals: operation.payload.name, mode: "insensitive" } },
            select: { id: true },
          });
          if (exists) problem = "La categoría ya existe.";
          break;
        }
        case "CREATE_DISCOUNT": {
          const items = await db.catalogItem.findMany({
            where: { id: { in: operation.payload.itemIds } },
            select: { id: true },
          });
          if (items.length === 0) problem = "Los ítems indicados no existen.";
          else if (items.length < operation.payload.itemIds.length)
            problem = "Algunos ítems del descuento no existen.";
          break;
        }
      }
    }

    checks.push(
      problem ? { index, ok: false, message: problem } : { index, ok: true, message: "" },
    );
  }

  return checks;
}

export async function applyAgentProposal(
  proposal: AgentProposal,
  user: CurrentUser,
  options: { rework?: (failed: OperationOutcome[]) => Promise<AgentProposal> } = {},
): Promise<ApplyProposalResult> {
  const operations = proposal.changes;

  const permissions = new Set(operations.map((operation) => permissionFor(operation.action)));
  for (const permission of permissions) {
    if (!can(user, permission)) {
      return {
        ok: false,
        message: "No tienes permiso para aplicar esta propuesta.",
        failures: [],
        appliedOperations: [],
      };
    }
  }

  const originalChecks = await preCheckOperations(operations);

  let reworkNote: string | null = null;
  let finalOperations: AgentProposal["changes"] = operations;
  let finalChecks: OperationOutcome[] = originalChecks;
  let reworked = false;

  const originalFailures = originalChecks.filter((entry) => !entry.ok);

  if (originalFailures.length > 0 && options.rework) {
    try {
      const next = await options.rework(originalFailures);
      const parsed = agentProposalSchema.safeParse(next);
      if (parsed.success && parsed.data.changes.length > 0) {
        const nextPermissions = new Set(
          parsed.data.changes.map((operation) => permissionFor(operation.action)),
        );
        const allowed = [...nextPermissions].every((permission) => can(user, permission));
        if (!allowed) {
          reworkNote =
            "El rework del lote incluía operaciones sin permiso; se aplicará lo que sea válido.";
        } else {
          finalOperations = parsed.data.changes;
          finalChecks = await preCheckOperations(finalOperations);
          reworked = true;
          reworkNote = `Se revisaron ${originalFailures.length} operación(es) y se generó una versión corregida.`;
        }
      } else {
        reworkNote = "El rework del lote no pudo validarse; se aplicará lo que sea válido.";
      }
    } catch {
      reworkNote = "El rework del lote no pudo generarse; se aplicará lo que sea válido.";
    }
  }

  const outcomes: OperationOutcome[] = [];
  const appliedOperations: AgentProposal["changes"] = [];

  for (const [index, operation] of finalOperations.entries()) {
    const check = finalChecks[index];
    if (!check.ok) {
      outcomes.push(check);
      continue;
    }

    try {
      const result = await runOperation(operation, user);
      outcomes.push({ index, ok: result.ok, message: result.message });
      if (result.ok) appliedOperations.push(operation);
    } catch (error) {
      outcomes.push({
        index,
        ok: false,
        message: error instanceof Error ? error.message : "No pudimos aplicar la operación.",
      });
    }
  }

  const totalOperations = finalOperations.length;

  const failures = outcomes.filter((entry) => !entry.ok);
  const applied = outcomes.filter((entry) => entry.ok);

  if (applied.length === 0) {
    const detail =
      failures.length > 0 ? ` ${failures.map((entry) => entry.message).join(" ")}` : "";
    return {
      ok: false,
      message: `No pudimos aplicar el lote.${detail}`,
      failures,
      appliedOperations,
    };
  }

  let message: string;
  if (failures.length === 0) {
    message = reworked
      ? `Aplicados ${applied.length} cambio(s) tras revisar el lote.`
      : `Aplicados ${applied.length} cambio(s).`;
  } else {
    const note = reworkNote ? `${reworkNote} ` : "";
    message = `${note}Aplicados ${applied.length} de ${totalOperations} cambio(s): ${failures
      .map((entry) => entry.message)
      .join(" ")}`;
  }

  return { ok: failures.length === 0, message: message.trim(), failures, appliedOperations };
}

export async function reworkProposal(
  original: AgentProposal,
  failures: OperationOutcome[],
): Promise<AgentProposal> {
  const provider = await resolveProvider().catch(() => null);
  if (!provider) {
    return original;
  }

  const failedIndexes = failures.map((entry) => entry.index);
  const keptChanges = original.changes.filter(
    (operation, index) => !failedIndexes.includes(index),
  );

  const settings = await getSettings().catch(() => null);
  const businessName = settings?.businessName ?? "el negocio";

  const system = [
    `Eres el agente administrativo de ${businessName}.`,
    "Recibes un lote de operaciones y una lista de las que fallaron, con el motivo.",
    "Devuelve un lote corregido: las operaciones que fallaron deben reescribirse usando solo IDs existentes del contexto o descartarse si no es posible.",
    "Si no puedes corregir una operación, omítela del lote.",
    "Mantén las operaciones que ya estaban bien.",
    "Máximo 10 operaciones.",
    "",
    "LOTE ORIGINAL (solo las falladas):",
    JSON.stringify(failedIndexes.map((index) => original.changes[index]), null, 2),
    "",
    "FALLAS:",
    JSON.stringify(failures.map((entry) => ({ índice: entry.index, motivo: entry.message })), null, 2),
    "",
    "OPERACIONES QUE DEBES PRESERVAR:",
    JSON.stringify(keptChanges, null, 2),
  ].join("\n");

  try {
    const { output, usage } = await generateText({
      model: provider.model,
      output: Output.object({ schema: agentProposalSchema }),
      system,
      prompt: "Corrige el lote y devuelve la versión final.",
      temperature: 0.2,
      maxOutputTokens: 3000,
    });

    if (!output) return original;

    await recordUsage({
      provider: provider.provider,
      model: provider.modelId,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    });

    const merged = agentProposalSchema.parse({
      summary: output.summary,
      changes: [
        ...keptChanges,
        ...output.changes.filter((operation) => {
          const key = `${operation.action}:${JSON.stringify(operation.payload)}`;
          return !keptChanges.some(
            (existing) => `${existing.action}:${JSON.stringify(existing.payload)}` === key,
          );
        }),
      ],
    });

    return merged;
  } catch (error) {
    await recordProviderError(provider.configId, error);
    return original;
  }
}

export async function applyAgentAction(
  action: AgentProposal,
  user: CurrentUser,
): Promise<ApplyResult> {
  const result = await applyAgentProposal(action, user, {
    rework: (failed) => reworkProposal(action, failed),
  });
  return result.ok
    ? { ok: true, message: result.message }
    : { ok: false, error: result.message };
}
