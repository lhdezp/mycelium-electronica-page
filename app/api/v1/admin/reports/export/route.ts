import type { ItemKind, StockMovementType } from "@prisma/client";
import { ApiError, handleApi } from "@/lib/api/v1/http";
import { can, canAny, canReadLocation } from "@/lib/auth/current-user";
import { endOfDayInTimeZone, startOfDayInTimeZone } from "@/lib/dates";
import { getSettings } from "@/lib/settings";
import { productSalesReport, salesReport, stockMovementReport } from "@/lib/reports";
import { generateSalesReportExcel } from "@/lib/reports/excel-generator";
import {
  catalogWorkbook,
  inventoryWorkbook,
  movementsWorkbook,
  productSalesWorkbook,
  salesWorkbook,
} from "@/lib/xlsx";
import { slugify } from "@/lib/utils";
import {
  XLSX_CONTENT_TYPE,
  binaryResponse,
  requireStaff,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MOVEMENT_TYPES = ["PURCHASE", "SALE", "ADJUSTMENT", "TRANSFER", "RETURN"] as const;
const PAYMENT_METHODS = ["CASH", "TRANSFER", "CARD", "OTHER"] as const;

function parseDateParam(value: string, label: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw ApiError.badRequest(`La fecha "${label}" no es válida.`);
  return date;
}

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaff(request);
    const url = new URL(request.url);
    const type = (url.searchParams.get("type") ?? "").trim();
    const settings = await getSettings();
    const today = new Date().toISOString().slice(0, 10);
    const locationParam = (url.searchParams.get("location") ?? "").trim();
    const fromParam = (url.searchParams.get("from") ?? "").trim();
    const toParam = (url.searchParams.get("to") ?? "").trim();
    const fromDate = fromParam ? startOfDayInTimeZone(fromParam, settings.timezone) : null;
    const toDate = toParam ? endOfDayInTimeZone(toParam, settings.timezone) : null;
    const rangeLabel = `${fromParam || "inicio"} a ${toParam || "hoy"}`;
    const scopedLocationIds = user.role === "ADMIN" ? null : user.locations.map((entry) => entry.id);

    if (type === "catalog") {
      if (!can(user, "CATALOG_READ")) throw ApiError.forbidden();
      const buffer = await catalogWorkbook(settings.businessName);
      return binaryResponse(buffer, {
        filename: `catalogo-${slugify(settings.businessName)}-${today}.xlsx`,
        contentType: XLSX_CONTENT_TYPE,
      });
    }

    if (type === "sales") {
      if (!can(user, "REPORTS_READ")) throw ApiError.forbidden();
      if (locationParam && !canReadLocation(user, locationParam)) {
        throw ApiError.forbidden("Sin acceso a esa sede.");
      }
      const report = await salesReport({
        locationId: locationParam || null,
        locationIds: locationParam ? null : scopedLocationIds,
        from: fromDate,
        to: toDate,
      });
      const buffer = await salesWorkbook(
        report.sales,
        rangeLabel,
        settings.businessName,
      );
      return binaryResponse(buffer, {
        filename: `ventas-${slugify(settings.businessName)}-${today}.xlsx`,
        contentType: XLSX_CONTENT_TYPE,
      });
    }

    if (type === "inventory") {
      if (!canAny(user, ["INVENTORY_READ", "REPORTS_READ"])) throw ApiError.forbidden();
      if (locationParam && !canReadLocation(user, locationParam)) {
        throw ApiError.forbidden("Sin acceso a esa sede.");
      }
      const locationIds =
        user.role === "ADMIN"
          ? locationParam
            ? [locationParam]
            : null
          : locationParam
            ? [locationParam]
            : scopedLocationIds;
      const buffer = await inventoryWorkbook(locationIds, settings.businessName);
      return binaryResponse(buffer, {
        filename: `inventario-${slugify(settings.businessName)}-${today}.xlsx`,
        contentType: XLSX_CONTENT_TYPE,
      });
    }

    if (type === "products") {
      if (!canAny(user, ["REPORTS_READ", "SALES_READ"])) throw ApiError.forbidden();
      if (locationParam && !canReadLocation(user, locationParam)) {
        throw ApiError.forbidden("Sin acceso a esa sede.");
      }
      const kindParam = (url.searchParams.get("kind") ?? "").trim();
      const kind: ItemKind | null =
        kindParam === "PRODUCT" || kindParam === "SERVICE" ? kindParam : null;
      const categoryId = (url.searchParams.get("category") ?? "").trim() || undefined;
      const report = await productSalesReport(
        {
          locationId: locationParam || null,
          locationIds: locationParam ? null : scopedLocationIds,
          from: fromDate,
          to: toDate,
        },
        { kind: kind ?? undefined, categoryId },
      );
      const buffer = await productSalesWorkbook(
        report.items,
        rangeLabel,
        settings.businessName,
      );
      return binaryResponse(buffer, {
        filename: `productos-vendidos-${slugify(settings.businessName)}-${today}.xlsx`,
        contentType: XLSX_CONTENT_TYPE,
      });
    }

    if (type === "movements") {
      if (!canAny(user, ["INVENTORY_READ", "REPORTS_READ"])) throw ApiError.forbidden();
      if (locationParam && !canReadLocation(user, locationParam)) {
        throw ApiError.forbidden("Sin acceso a esa sede.");
      }
      const typeParam = (url.searchParams.get("type") ?? "").trim();
      const movementType = (MOVEMENT_TYPES as readonly string[]).includes(typeParam)
        ? (typeParam as StockMovementType)
        : null;
      const itemId = (url.searchParams.get("item") ?? "").trim() || undefined;
      const report = await stockMovementReport(
        {
          locationId: locationParam || null,
          locationIds: locationParam ? null : scopedLocationIds,
          from: fromDate,
          to: toDate,
        },
        { type: movementType ?? undefined, itemId },
      );
      const buffer = await movementsWorkbook(
        report.movements as Parameters<typeof movementsWorkbook>[0],
        rangeLabel,
        settings.businessName,
      );
      return binaryResponse(buffer, {
        filename: `movimientos-${slugify(settings.businessName)}-${today}.xlsx`,
        contentType: XLSX_CONTENT_TYPE,
      });
    }

    if (type === "advanced") {
      if (!can(user, "REPORTS_READ")) throw ApiError.forbidden();
      const startDateParam = (url.searchParams.get("startDate") ?? "").trim();
      const endDateParam = (url.searchParams.get("endDate") ?? "").trim();
      if (!startDateParam || !endDateParam) {
        throw ApiError.badRequest("startDate y endDate son requeridos");
      }
      const locationId = (url.searchParams.get("locationId") ?? "").trim();
      if (locationId && !canReadLocation(user, locationId)) {
        throw ApiError.forbidden("Sin acceso a esa sede.");
      }
      const userId = (url.searchParams.get("userId") ?? "").trim();
      const paymentMethodRaw = (url.searchParams.get("paymentMethod") ?? "").trim();
      const paymentMethod = (PAYMENT_METHODS as readonly string[]).includes(paymentMethodRaw)
        ? paymentMethodRaw
        : undefined;
      const buffer = await generateSalesReportExcel({
        startDate: parseDateParam(startDateParam, "inicio"),
        endDate: parseDateParam(endDateParam, "fin"),
        locationId: locationId || undefined,
        userId: userId || undefined,
        paymentMethod,
      });
      return binaryResponse(buffer, {
        filename: `reporte-ventas-${today}.xlsx`,
        contentType: XLSX_CONTENT_TYPE,
      });
    }

    throw ApiError.badRequest("Tipo de exportación no válido.");
  });
}
