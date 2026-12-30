import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { can, canReadLocation } from "@/lib/auth/current-user";
import {
  dailySalesReport,
  paymentMethodReport,
  productSalesReport,
  salesComparisonReport,
  salesReport,
} from "@/lib/reports";
import {
  accessibleLocationsWhere,
  requireStaffPermission,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

function parseDateBoundary(value: string, end: boolean): Date {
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
    const user = await requireStaffPermission(request, "REPORTS_READ");
    const url = new URL(request.url);
    const locationParam = (url.searchParams.get("location") ?? "").trim();
    const fromParam = (url.searchParams.get("from") ?? "").trim();
    const toParam = (url.searchParams.get("to") ?? "").trim();

    const locations = await db.location.findMany({
      where: accessibleLocationsWhere(user),
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
    const selected = locations.find((entry) => entry.id === locationParam) ?? null;
    if (locationParam && !selected && !canReadLocation(user, locationParam)) {
      throw ApiError.forbidden("Sin acceso a esa sede.");
    }

    const today = new Date();
    const defaultFrom = new Date(today.getFullYear(), today.getMonth(), 1);
    const fromDate = fromParam ? parseDateBoundary(fromParam, false) : defaultFrom;
    const toDate = toParam ? parseDateBoundary(toParam, true) : today;

    const periodLength = toDate.getTime() - fromDate.getTime();
    const prevFromDate = new Date(fromDate.getTime() - periodLength);
    const prevToDate = new Date(fromDate.getTime() - 1);

    const scope = {
      locationId: selected?.id ?? null,
      locationIds: user.role === "ADMIN" ? null : locations.map((entry) => entry.id),
      from: fromDate,
      to: toDate,
    };

    const [report, comparison, dailySales, paymentMethods, productSales] = await Promise.all([
      salesReport(scope),
      salesComparisonReport(scope, {
        locationId: scope.locationId,
        locationIds: scope.locationIds,
        from: prevFromDate,
        to: prevToDate,
      }),
      dailySalesReport(scope),
      paymentMethodReport(scope),
      productSalesReport(scope),
    ]);

    return apiJson({
      canExport: can(user, "REPORTS_READ"),
      canCatalogRead: can(user, "CATALOG_READ"),
      canCatalogWrite: can(user, "CATALOG_WRITE"),
      locations,
      selectedLocationId: selected?.id ?? null,
      range: {
        from: fromParam || isoDate(fromDate),
        to: toParam || isoDate(toDate),
      },
      summary: {
        count: report.count,
        total: report.total,
        discount: report.discount,
        averageTicket: report.count ? report.total / report.count : 0,
        revenueGrowth: comparison.revenueGrowth,
        countGrowth: comparison.countGrowth,
        avgTicketGrowth: comparison.avgTicketGrowth,
        previousTotal: comparison.previous.total,
        previousCount: comparison.previous.count,
      },
      byLocation: report.locations,
      comparisonByLocation: report.locations.slice(0, 5).map((location) => {
        const previous = comparison.previous.locations.find(
          (entry) => entry.name === location.name,
        );
        return {
          name: location.name,
          current: location.total,
          previous: previous?.total ?? 0,
        };
      }),
      daily: dailySales.daily,
      totalDays: dailySales.totalDays,
      paymentMethods: paymentMethods.methods,
      topProducts: productSales.items.slice(0, 10),
      users: report.users,
    });
  });
}
