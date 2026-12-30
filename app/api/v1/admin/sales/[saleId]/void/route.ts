import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { canWriteLocation } from "@/lib/auth/current-user";
import { voidSale } from "@/lib/sales";
import { requireStaffPermission } from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ saleId: string }> },
) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "SALES_WRITE");
    const { saleId } = await params;
    if (!saleId) throw ApiError.badRequest("Venta inválida.");

    const sale = await db.sale.findUnique({
      where: { id: saleId },
      select: { locationId: true, status: true },
    });
    if (!sale || !canWriteLocation(user, sale.locationId)) {
      throw ApiError.forbidden("No puedes anular esta venta.");
    }
    if (sale.status === "VOID") {
      throw ApiError.badRequest("La venta ya estaba anulada.");
    }

    const voided = await voidSale(saleId, user.id);
    if (!voided) throw ApiError.badRequest("No puedes anular esta venta.");

    return apiJson({ message: "Venta anulada y stock devuelto." });
  });
}
