import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { can } from "@/lib/auth/current-user";
import {
  asBoolean,
  dateOrNull,
  jsonBody,
  optionalString,
  requireStaffPermission,
  trimmed,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "CATALOG_READ");
    const [groups, items] = await Promise.all([
      db.discountGroup.findMany({
        include: {
          items: {
            include: { item: { select: { id: true, name: true, sku: true } } },
          },
        },
        orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      }),
      db.catalogItem.findMany({
        where: { isActive: true },
        select: { id: true, name: true, sku: true, kind: true, price: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return apiJson({
      canWrite: can(user, "CATALOG_WRITE"),
      groups: groups.map((group) => ({
        id: group.id,
        name: group.name,
        description: group.description,
        type: group.type,
        value: Number(group.value),
        minQuantity: group.minQuantity,
        priority: group.priority,
        stackable: group.stackable,
        isActive: group.isActive,
        startsAt: group.startsAt ? group.startsAt.toISOString() : null,
        endsAt: group.endsAt ? group.endsAt.toISOString() : null,
        itemIds: group.items.map((entry) => entry.itemId),
        items: group.items.map((entry) => entry.item),
      })),
      items: items.map((item) => ({
        id: item.id,
        name: item.name,
        sku: item.sku,
        kind: item.kind,
        price: Number(item.price),
      })),
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "CATALOG_WRITE");
    const body = await jsonBody(request);
    const id = trimmed(body.id);
    const name = trimmed(body.name);
    const description = optionalString(body.description);
    const type = trimmed(body.type, "PERCENT") === "FIXED" ? "FIXED" : "PERCENT";
    const rawValue = Math.trunc(Number(body.value ?? 0) || 0);
    const value = Math.max(0, rawValue);
    const minQuantity = Math.max(1, Math.trunc(Number(body.minQuantity ?? 1) || 1));
    const priority = Math.trunc(Number(body.priority ?? 0) || 0);
    const stackable = asBoolean(body.stackable, false);
    const isActive = asBoolean(body.isActive, false);
    const startsAt = dateOrNull(body.startsAt);
    const endsAt = dateOrNull(body.endsAt);
    const itemIds = Array.isArray(body.itemIds)
      ? body.itemIds.map((entry) => String(entry ?? "")).filter(Boolean)
      : [];

    if (name.length < 2) throw ApiError.badRequest("El nombre debe tener al menos 2 caracteres.");
    if (type === "PERCENT" && value > 100) {
      throw ApiError.badRequest("Un descuento porcentual no puede superar el 100%.");
    }
    if (startsAt && endsAt && endsAt < startsAt) {
      throw ApiError.badRequest("La fecha de fin no puede ser anterior a la de inicio.");
    }

    const data = {
      name,
      description,
      type: type as "PERCENT" | "FIXED",
      value,
      minQuantity,
      priority,
      stackable,
      isActive,
      startsAt,
      endsAt,
    };

    let groupId = id;
    if (id) {
      const existing = await db.discountGroup.findUnique({ where: { id }, select: { id: true } });
      if (!existing) throw ApiError.notFound("El descuento ya no existe.");
      await db.discountGroup.update({ where: { id }, data });
      await db.discountGroupItem.deleteMany({ where: { groupId: id } });
    } else {
      const created = await db.discountGroup.create({ data });
      groupId = created.id;
    }

    if (itemIds.length > 0) {
      await db.discountGroupItem.createMany({
        data: itemIds.map((itemId) => ({ groupId, itemId })),
        skipDuplicates: true,
      });
    }

    return apiJson({ id: groupId, message: id ? "Descuento actualizado." : "Descuento creado." });
  });
}

export async function DELETE(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "CATALOG_WRITE");
    const url = new URL(request.url);
    let id = (url.searchParams.get("id") ?? "").trim();
    if (!id) {
      const body = await request.json().catch(() => ({}));
      id = trimmed((body as Record<string, unknown> | null)?.id);
    }
    if (!id) throw ApiError.badRequest("Descuento inválido.");
    await db.discountGroup.deleteMany({ where: { id } });
    return apiJson({ message: "Descuento eliminado." });
  });
}
