import { db } from "@/lib/db";
import { ApiError, handleApi } from "@/lib/api/v1/http";
import { canReadLocation } from "@/lib/auth/current-user";
import { generateInvoicePDF } from "@/lib/invoices/pdf-generator";
import {
  binaryResponse,
  requireStaffPermission,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ saleId: string }> },
) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "SALES_READ");
    const { saleId } = await params;
    const sale = await db.sale.findUnique({
      where: { id: saleId },
      select: { id: true, code: true, locationId: true },
    });
    if (!sale) throw ApiError.notFound("Venta no encontrada.");
    if (!canReadLocation(user, sale.locationId)) {
      throw ApiError.forbidden("Sin acceso a esa sede.");
    }

    const pdf = await generateInvoicePDF(saleId);
    return binaryResponse(pdf, {
      filename: `factura-${sale.code}.pdf`,
      contentType: "application/pdf",
    });
  });
}
