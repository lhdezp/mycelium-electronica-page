import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { canReadLocation } from "@/lib/auth/current-user";
import { getSalesReport } from "@/lib/reports/queries";
import {
  accessibleLocationsWhere,
  requireStaffPermission,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

const PAYMENT_METHODS = ["CASH", "TRANSFER", "CARD", "OTHER"] as const;

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "REPORTS_READ");
    const url = new URL(request.url);
    const startDateParam = (url.searchParams.get("startDate") ?? "").trim();
    const endDateParam = (url.searchParams.get("endDate") ?? "").trim();
    const locationId = (url.searchParams.get("locationId") ?? "").trim();
    const userId = (url.searchParams.get("userId") ?? "").trim();
    const paymentMethodRaw = (url.searchParams.get("paymentMethod") ?? "").trim();
    const paymentMethod = (PAYMENT_METHODS as readonly string[]).includes(paymentMethodRaw)
      ? paymentMethodRaw
      : "";

    if (!startDateParam || !endDateParam) {
      throw ApiError.badRequest("startDate y endDate son requeridos");
    }
    const startDate = new Date(startDateParam);
    const endDate = new Date(endDateParam);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw ApiError.badRequest("Las fechas del reporte no son válidas.");
    }
    if (locationId && !canReadLocation(user, locationId)) {
      throw ApiError.forbidden("Sin acceso a esa sede.");
    }

    const [report, locations, users] = await Promise.all([
      getSalesReport({
        startDate,
        endDate,
        locationId: locationId || undefined,
        userId: userId || undefined,
        paymentMethod: paymentMethod || undefined,
      }),
      db.location.findMany({
        where: accessibleLocationsWhere(user),
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      db.user.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return apiJson({
      locations,
      users,
      items: report.map((item) => ({
        itemId: item.itemId,
        itemName: item.itemName,
        itemSku: item.itemSku,
        categoryName: item.categoryName ?? null,
        quantitySold: item.quantitySold,
        totalRevenue: item.totalRevenue.toNumber(),
        totalCost: item.totalCost.toNumber(),
        totalProfit: item.totalProfit.toNumber(),
        profitMargin: item.profitMargin,
      })),
    });
  });
}
