import "server-only";
import { db } from "@/lib/db";
import { adjustStock, initializeItemLocations } from "@/lib/inventory";
import { slugify } from "@/lib/utils";
import { can, canWriteLocation, type CurrentUser } from "@/lib/auth-helpers";
import type { AgentAction } from "@/lib/agent/proposals";

export type ApplyResult = { ok: true; message: string } | { ok: false; error: string };

function permissionFor(action: AgentAction["action"]) {
  if (action === "SET_STOCK") return "INVENTORY_WRITE" as const;
  if (action === "UPDATE_SETTINGS") return "SETTINGS_MANAGE" as const;
  return "CATALOG_WRITE" as const;
}

export async function applyAgentAction(
  action: AgentAction,
  user: CurrentUser,
): Promise<ApplyResult> {
  const permission = permissionFor(action.action);
  if (!can(user, permission)) {
    return { ok: false, error: "No tenés permiso para aplicar esta propuesta." };
  }

  try {
    switch (action.action) {
      case "CREATE_ITEM": {
        const payload = action.payload;
        const category = await db.category.findFirst({
          where: { name: { equals: payload.categoryName, mode: "insensitive" } },
        });
        if (!category) return { ok: false, error: `No existe la categoría ${payload.categoryName}.` };

        const sku = payload.sku.toUpperCase();
        const existing = await db.catalogItem.findUnique({ where: { sku } });
        if (existing) return { ok: false, error: `Ya existe el SKU ${sku}.` };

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
            priceCents: payload.priceCents,
            costCents: payload.costCents ?? 0,
            durationMinutes: payload.durationMinutes ?? null,
            warrantyDays: payload.warrantyDays ?? null,
          },
        });
        await initializeItemLocations(item.id);
        return { ok: true, message: `Ítem creado: ${item.name}.` };
      }

      case "UPDATE_ITEM": {
        const { itemId, ...data } = action.payload;
        const item = await db.catalogItem.findUnique({ where: { id: itemId } });
        if (!item) return { ok: false, error: "El ítem no existe." };
        await db.catalogItem.update({
          where: { id: itemId },
          data: { ...data, version: { increment: 1 } },
        });
        return { ok: true, message: `Ítem actualizado: ${data.name ?? item.name}.` };
      }

      case "CREATE_CATEGORY": {
        const payload = action.payload;
        const exists = await db.category.findFirst({
          where: { name: { equals: payload.name, mode: "insensitive" } },
        });
        if (exists) return { ok: false, error: "La categoría ya existe." };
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
        const { categoryId, ...data } = action.payload;
        const category = await db.category.findUnique({ where: { id: categoryId } });
        if (!category) return { ok: false, error: "La categoría no existe." };
        await db.category.update({ where: { id: categoryId }, data });
        return { ok: true, message: `Categoría actualizada: ${data.name ?? category.name}.` };
      }

      case "CREATE_DISCOUNT": {
        const payload = action.payload;
        const items = await db.catalogItem.findMany({
          where: { id: { in: payload.itemIds } },
          select: { id: true },
        });
        if (items.length === 0) return { ok: false, error: "Los ítems indicados no existen." };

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
        return { ok: true, message: `Descuento creado: ${created.name}.` };
      }

      case "UPDATE_DISCOUNT": {
        const { discountId, ...data } = action.payload;
        const discount = await db.discountGroup.findUnique({ where: { id: discountId } });
        if (!discount) return { ok: false, error: "El descuento no existe." };
        await db.discountGroup.update({ where: { id: discountId }, data });
        return { ok: true, message: `Descuento actualizado: ${data.name ?? discount.name}.` };
      }

      case "SET_STOCK": {
        const payload = action.payload;
        if (!canWriteLocation(user, payload.locationId)) {
          return { ok: false, error: "No tenés permiso de escritura en esa sede." };
        }
        const item = await db.catalogItem.findUnique({ where: { id: payload.itemId } });
        if (!item) return { ok: false, error: "El ítem no existe." };

        const result = await adjustStock({
          locationId: payload.locationId,
          itemId: payload.itemId,
          userId: user.id,
          quantity: payload.quantity,
          absolute: true,
          type: "ADJUSTMENT",
          reason: payload.reason ?? "Ajuste solicitado al agente",
        });
        if (!result.ok) return { ok: false, error: "No pudimos ajustar el stock." };
        return {
          ok: true,
          message: `Stock de ${item.name} actualizado a ${result.quantity}.`,
        };
      }

      case "UPDATE_SETTINGS": {
        const payload = action.payload;
        await db.businessSettings.upsert({
          where: { id: "singleton" },
          update: payload,
          create: { id: "singleton", ...payload },
        });
        return { ok: true, message: "Ajustes del negocio actualizados." };
      }

      default:
        return { ok: false, error: "Acción no soportada." };
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "No pudimos aplicar la propuesta.",
    };
  }
}
