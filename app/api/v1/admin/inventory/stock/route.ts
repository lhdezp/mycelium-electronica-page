import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { canReadLocation } from "@/lib/auth/current-user";
import { requireStaffAnyPermission } from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffAnyPermission(request, [
      "INVENTORY_READ",
      "SALES_READ",
      "SALES_WRITE",
    ]);
    const locationId = (new URL(request.url).searchParams.get("locationId") ?? "").trim();
    if (!locationId) throw ApiError.badRequest("Falta la sede.");
    if (!canReadLocation(user, locationId)) {
      throw ApiError.forbidden("Sin acceso a esa sede.");
    }

    const inventory = await db.inventory.findMany({
      where: { locationId },
      select: { itemId: true, quantity: true },
    });

    return apiJson({
      locationId,
      stock: Object.fromEntries(inventory.map((entry) => [entry.itemId, entry.quantity])),
    });
  });
}
