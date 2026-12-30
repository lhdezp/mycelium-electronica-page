import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { compareItemAcrossLocations } from "@/lib/reports/queries";
import { requireStaffPermission } from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "LOCATIONS_MANAGE");
    const url = new URL(request.url);
    const itemId = (url.searchParams.get("itemId") ?? "").trim();
    const daysBack = Math.max(1, Number(url.searchParams.get("daysBack") ?? 30) || 30);
    if (!itemId) throw ApiError.badRequest("itemId es requerido");

    const comparison = await compareItemAcrossLocations(itemId, daysBack);
    if (!comparison) throw ApiError.notFound("Producto no encontrado");

    return apiJson({ daysBack, ...comparison });
  });
}
