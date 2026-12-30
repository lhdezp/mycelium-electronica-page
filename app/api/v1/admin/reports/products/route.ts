import type { ItemKind } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { canReadLocation } from "@/lib/auth/current-user";
import { productSalesReport } from "@/lib/reports";
import {
  accessibleLocationsWhere,
  requireStaffPermission,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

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
    const user = await requireStaffPermission(request, "REPORTS_READ");
    const url = new URL(request.url);
    const locationParam = (url.searchParams.get("location") ?? "").trim();
    const fromParam = (url.searchParams.get("from") ?? "").trim();
    const toParam = (url.searchParams.get("to") ?? "").trim();
    const kindParam = (url.searchParams.get("kind") ?? "").trim();
    const categoryParam = (url.searchParams.get("category") ?? "").trim();

    const [locations, categories] = await Promise.all([
      db.location.findMany({
        where: accessibleLocationsWhere(user),
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      db.category.findMany({
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
    ]);

    if (locationParam && !canReadLocation(user, locationParam)) {
      throw ApiError.forbidden("Sin acceso a esa sede.");
    }

    const selected = locations.find((entry) => entry.id === locationParam) ?? null;
    const selectedCategory = categories.find((entry) => entry.id === categoryParam) ?? null;
    const selectedKind: ItemKind | null =
      kindParam === "PRODUCT" || kindParam === "SERVICE" ? kindParam : null;

    const today = new Date();
    const defaultFrom = new Date(today.getFullYear(), today.getMonth(), 1);
    const fromDate = fromParam ? parseBoundary(fromParam, false) : defaultFrom;
    const toDate = toParam ? parseBoundary(toParam, true) : today;

    const report = await productSalesReport(
      {
        locationId: selected?.id ?? null,
        locationIds: user.role === "ADMIN" ? null : locations.map((entry) => entry.id),
        from: fromDate,
        to: toDate,
      },
      {
        kind: selectedKind ?? undefined,
        categoryId: selectedCategory?.id ?? undefined,
      },
    );

    return apiJson({
      locations,
      categories,
      selectedLocationId: selected?.id ?? null,
      kind: selectedKind,
      categoryId: selectedCategory?.id ?? null,
      range: {
        from: fromParam || isoDate(fromDate),
        to: toParam || isoDate(toDate),
      },
      summary: {
        totalUnits: report.totalUnits,
        totalRevenue: report.totalRevenue,
        distinctProducts: report.distinctProducts,
      },
      items: report.items,
    });
  });
}
