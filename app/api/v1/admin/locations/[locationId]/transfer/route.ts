import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { transferLocationStock } from "@/lib/inventory";
import {
  jsonBody,
  requireStaffPermission,
  trimmed,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

const REASON_MESSAGES: Record<string, string> = {
  same_location: "Elegí una sede distinta como destino.",
  missing_location: "Alguna de las sedes ya no existe.",
  no_stock: "La sede origen no tiene stock para transferir.",
  conflict: "El stock cambió mientras se transfería. Intenta de nuevo.",
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ locationId: string }> },
) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "LOCATIONS_MANAGE");
    const { locationId: fromId } = await params;
    const body = await jsonBody(request);
    const toId = trimmed(body.toId);

    if (!fromId || !toId || fromId === toId) {
      throw ApiError.badRequest("Elige una sede distinta como destino.");
    }

    const result = await transferLocationStock({
      fromLocationId: fromId,
      toLocationId: toId,
      userId: user.id,
      reason: "Transferencia entre sedes",
    });

    if (!result.ok) {
      throw ApiError.badRequest(REASON_MESSAGES[result.reason] ?? "No se pudo completar la transferencia.");
    }

    await db.auditLog.create({
      data: {
        userId: user.id,
        action: "LOCATION_STOCK_TRANSFERRED",
        entity: "Location",
        entityId: fromId,
        after: {
          from: fromId,
          to: toId,
          items: result.items,
          units: result.units,
        },
      },
    });

    return apiJson({
      items: result.items,
      units: result.units,
      message:
        "Transferencia completada. La sede origen quedó vacía; podés desactivarla o eliminarla cuando quieras.",
    });
  });
}
