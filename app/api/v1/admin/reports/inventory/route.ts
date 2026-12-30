import type { StockMovementType } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { canReadLocation } from "@/lib/auth/current-user";
import { inventoryReport, stockMovementReport } from "@/lib/reports";
import {
  accessibleLocationsWhere,
  requireStaffPermission,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

const MOVEMENT_TYPES = ["PURCHASE", "SALE", "ADJUSTMENT", "TRANSFER", "RETURN"] as const;

function parseBoundary(value: string, end: boolean): Date {
  const date = new Date(`${value}T${end ? "23:59:59" : "00:00:00"}`);
  if (Number.isNaN(date.getTime())) throw ApiError.badRequest("La fecha no es válida.");
  return date;
}

function isoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "INVENTORY_READ");
    const url = new URL(request.url);
    const locationParam = (url.searchParams.get("location") ?? "").trim();
    const fromParam = (url.searchParams.get("from") ?? "").trim();
    const toParam = (url.searchParams.get("to") ?? "").trim();
    const typeParam = (url.searchParams.get("type") ?? "").trim() as StockMovementType | "";
    const itemParam = (url.searchParams.get("item") ?? "").trim();
    const showMovements = url.searchParams.get("view") === "movements";

    const locations = await db.location.findMany({
      where: accessibleLocationsWhere(user),
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });

    if (locationParam && !canReadLocation(user, locationParam)) {
      throw ApiError.forbidden("Sin acceso a esa sede.");
    }
    const selected = locations.find((entry) => entry.id === locationParam) ?? null;
    const type = (MOVEMENT_TYPES as readonly string[]).includes(typeParam)
      ? (typeParam as StockMovementType)
      : null;

    const today = new Date();
    const defaultFrom = new Date(today.getFullYear(), today.getMonth(), 1);
    const fromDate = fromParam ? parseBoundary(fromParam, false) : defaultFrom;
    const toDate = toParam ? parseBoundary(toParam, true) : today;

    const inventoryLocationIds =
      user.role === "ADMIN"
        ? selected
          ? [selected.id]
          : null
        : selected
          ? [selected.id]
          : locations.map((entry) => entry.id);

    const [inventoryData, movementData] = await Promise.all([
      inventoryReport(inventoryLocationIds),
      stockMovementReport(
        {
          locationId: selected?.id ?? null,
          locationIds: user.role === "ADMIN" ? null : locations.map((entry) => entry.id),
          from: showMovements ? fromDate : undefined,
          to: showMovements ? toDate : undefined,
        },
        {
          type: type ?? undefined,
          itemId: itemParam || undefined,
        },
      ),
    ]);

    return apiJson({
      locations,
      selectedLocationId: selected?.id ?? null,
      view: showMovements ? "movements" : "stock",
      type,
      range: {
        from: fromParam || isoDate(fromDate),
        to: toParam || isoDate(toDate),
      },
      inventory: inventoryData,
      movements: {
        byType: movementData.byType,
        total: movementData.total,
        movements: movementData.movements.map((movement) => ({
          id: movement.id,
          type: movement.type,
          quantity: movement.quantity,
          reason: movement.reason,
          reference: movement.reference,
          createdAt: movement.createdAt.toISOString(),
          item: movement.item,
          location: movement.location,
          user: movement.user,
        })),
      },
    });
  });
}
