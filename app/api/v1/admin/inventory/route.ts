import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { can, canWriteLocation } from "@/lib/auth/current-user";
import {
  adjustStock,
  ensureAllInventory,
  ensureLocationInventory,
  getGlobalInventoryOverview,
} from "@/lib/inventory";
import {
  accessibleLocationsWhere,
  asInt,
  jsonBody,
  requireStaffPermission,
  trimmed,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "INVENTORY_READ");
    const url = new URL(request.url);
    const locationParam = (url.searchParams.get("location") ?? "").trim();

    const locations = await db.location.findMany({
      where: accessibleLocationsWhere(user),
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });

    const selected =
      locations.find((entry) => entry.id === locationParam) ?? null;
    const scopeIds = user.role === "ADMIN" ? null : locations.map((entry) => entry.id);

    const [overview, inventoryRows] = await Promise.all([
      getGlobalInventoryOverview(scopeIds),
      selected
        ? db.inventory.findMany({
            where: { locationId: selected.id },
            include: {
              item: {
                select: {
                  id: true,
                  name: true,
                  sku: true,
                  kind: true,
                  category: { select: { name: true } },
                },
              },
            },
            orderBy: { item: { name: "asc" } },
          })
        : Promise.resolve([]),
    ]);

    return apiJson({
      canAdjust: can(user, "INVENTORY_WRITE"),
      locations: locations.map((entry) => ({
        id: entry.id,
        name: entry.name,
        canWrite: canWriteLocation(user, entry.id),
      })),
      selectedLocationId: selected?.id ?? null,
      overview: {
        locations: overview.locations,
        totalUnits: overview.totalUnits,
        lowCount: overview.lowCount,
        rows: overview.rows.map((row) => ({
          id: row.id,
          name: row.name,
          sku: row.sku,
          total: row.total,
          minTotal: row.minTotal,
          lowLocations: row.lowLocations,
          isLow: row.total <= row.minTotal,
          byLocation: row.byLocation,
        })),
      },
      stock: inventoryRows.map((entry) => ({
        itemId: entry.itemId,
        name: entry.item.name,
        sku: entry.item.sku,
        kind: entry.item.kind,
        categoryName: entry.item.category?.name ?? null,
        quantity: entry.quantity,
        minQuantity: entry.minQuantity,
        isLow: entry.quantity <= entry.minQuantity,
      })),
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "INVENTORY_WRITE");
    const body = await jsonBody(request);
    const action = trimmed(body.action, "adjust");

    if (action === "repair") {
      if (user.role === "ADMIN") {
        await ensureAllInventory();
      } else {
        const writable = user.locations.filter((location) => location.canWrite);
        if (writable.length === 0) {
          throw ApiError.badRequest(
            "No tienes sedes con permiso de escritura para reparar.",
          );
        }
        for (const location of writable) {
          await ensureLocationInventory(location.id);
        }
      }
      return apiJson({ message: "Inventario reparado." });
    }

    const locationId = trimmed(body.locationId);
    const itemId = trimmed(body.itemId);
    const quantity = asInt(body.quantity, 0);
    const reason = trimmed(body.reason) || null;
    const mode = trimmed(body.mode, "set") === "delta" ? "delta" : "set";

    if (!locationId || !itemId) throw ApiError.badRequest("Faltan datos del ajuste.");
    if (!canWriteLocation(user, locationId)) {
      throw ApiError.forbidden("No tienes permiso de escritura en esta sede.");
    }

    const item = await db.catalogItem.findUnique({
      where: { id: itemId },
      select: { id: true },
    });
    if (!item) throw ApiError.notFound("El ítem ya no existe.");

    await adjustStock({
      locationId,
      itemId,
      userId: user.id,
      quantity,
      absolute: mode === "set",
      type: "ADJUSTMENT",
      reason: reason ?? (mode === "set" ? "Ajuste manual de inventario" : "Movimiento manual"),
    });

    return apiJson({ message: "Inventario actualizado." });
  });
}
