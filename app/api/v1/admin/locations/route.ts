import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { ensureLocationInventory } from "@/lib/inventory";
import { slugify } from "@/lib/utils";
import {
  asBoolean,
  jsonBody,
  optionalString,
  requireStaffPermission,
  trimmed,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "LOCATIONS_MANAGE");
    const [locations, salesCounts, movementCounts, stockRows] = await Promise.all([
      db.location.findMany({ orderBy: [{ isActive: "desc" }, { name: "asc" }] }),
      db.sale.groupBy({ by: ["locationId"], _count: { _all: true } }),
      db.stockMovement.groupBy({ by: ["locationId"], _count: { _all: true } }),
      db.inventory.groupBy({ by: ["locationId"], _sum: { quantity: true } }),
    ]);

    const salesMap = new Map(salesCounts.map((entry) => [entry.locationId, entry._count._all]));
    const movementsMap = new Map(
      movementCounts.map((entry) => [entry.locationId, entry._count._all]),
    );
    const stockMap = new Map(
      stockRows.map((entry) => [entry.locationId, entry._sum.quantity ?? 0]),
    );

    return apiJson({
      locations: locations.map((location) => ({
        id: location.id,
        name: location.name,
        slug: location.slug,
        address: location.address,
        phone: location.phone,
        hours: location.hours,
        isActive: location.isActive,
        salesCount: salesMap.get(location.id) ?? 0,
        movementsCount: movementsMap.get(location.id) ?? 0,
        stockUnits: stockMap.get(location.id) ?? 0,
      })),
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "LOCATIONS_MANAGE");
    const body = await jsonBody(request);
    const id = trimmed(body.id);
    const name = trimmed(body.name);
    const address = optionalString(body.address);
    const phone = optionalString(body.phone);
    const hours = optionalString(body.hours);
    const isActive = asBoolean(body.isActive, false);

    if (name.length < 2) {
      throw ApiError.badRequest("El nombre de la sede debe tener al menos 2 caracteres.");
    }

    if (id) {
      const existing = await db.location.findUnique({ where: { id }, select: { id: true } });
      if (!existing) throw ApiError.notFound("La sede ya no existe.");
      await db.location.update({
        where: { id },
        data: { name, address, phone, hours, isActive },
      });
    } else {
      let slug = slugify(name);
      const exists = await db.location.findUnique({ where: { slug }, select: { id: true } });
      if (exists) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
      const created = await db.location.create({
        data: { name, slug, address, phone, hours, isActive },
      });
      if (isActive) await ensureLocationInventory(created.id);
    }

    return apiJson({ id: id || undefined, message: id ? "Sede actualizada." : "Sede creada." });
  });
}

export async function DELETE(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "LOCATIONS_MANAGE");
    const url = new URL(request.url);
    let id = (url.searchParams.get("id") ?? "").trim();
    if (!id) {
      const body = await request.json().catch(() => ({}));
      id = trimmed((body as Record<string, unknown> | null)?.id);
    }
    if (!id) throw ApiError.badRequest("Sede inválida.");

    const location = await db.location.findUnique({ where: { id }, select: { name: true } });
    if (!location) throw ApiError.notFound("La sede ya no existe.");

    const [sales, movements, stockLines] = await Promise.all([
      db.sale.count({ where: { locationId: id } }),
      db.stockMovement.count({ where: { locationId: id } }),
      db.inventory.count({ where: { locationId: id, quantity: { gt: 0 } } }),
    ]);

    const snapshot = { name: location.name, sales, movements, stockLines } satisfies Record<
      string,
      unknown
    >;
    const canHardDelete = sales === 0 && movements === 0 && stockLines === 0;

    if (canHardDelete) {
      try {
        await db.$transaction([
          db.location.delete({ where: { id } }),
          db.auditLog.create({
            data: {
              userId: user.id,
              action: "LOCATION_DELETED",
              entity: "Location",
              entityId: id,
              before: snapshot as unknown as Prisma.InputJsonValue,
            },
          }),
        ]);
        return apiJson({ message: "Sede eliminada." });
      } catch {
        // A sale or movement appeared between the check and the delete; deactivate below.
      }
    }

    await db.$transaction([
      db.location.update({ where: { id }, data: { isActive: false } }),
      db.auditLog.create({
        data: {
          userId: user.id,
          action: "LOCATION_DEACTIVATED",
          entity: "Location",
          entityId: id,
          before: snapshot as unknown as Prisma.InputJsonValue,
        },
      }),
    ]);

    return apiJson({ message: "La sede tiene historial: se desactivó en lugar de eliminarse." });
  });
}
