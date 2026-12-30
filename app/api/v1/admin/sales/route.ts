import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { can, canWriteLocation } from "@/lib/auth/current-user";
import { createSale, type SaleRequestLine } from "@/lib/sales";
import { formatMoney } from "@/lib/money";
import {
  accessibleLocationsWhere,
  jsonBody,
  optionalString,
  requireStaffPermission,
  toNumber,
  trimmed,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

const PAYMENT_METHODS = ["CASH", "TRANSFER", "CARD", "OTHER"] as const;
type PaymentMethodValue = (typeof PAYMENT_METHODS)[number];

function parsePaymentMethod(value: unknown): PaymentMethodValue {
  const raw = trimmed(value, "CASH");
  return (PAYMENT_METHODS as readonly string[]).includes(raw)
    ? (raw as PaymentMethodValue)
    : "CASH";
}

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "SALES_READ");
    const url = new URL(request.url);
    const locationParam = (url.searchParams.get("location") ?? "").trim();
    const from = (url.searchParams.get("from") ?? "").trim();
    const to = (url.searchParams.get("to") ?? "").trim();
    const status = (url.searchParams.get("status") ?? "").trim();

    const locations = await db.location.findMany({
      where: accessibleLocationsWhere(user),
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
    const selected = locations.find((entry) => entry.id === locationParam) ?? null;

    const fromDate = from ? new Date(`${from}T00:00:00`) : null;
    const toDate = to ? new Date(`${to}T23:59:59`) : null;
    if ((fromDate && Number.isNaN(fromDate.getTime())) || (toDate && Number.isNaN(toDate.getTime()))) {
      throw ApiError.badRequest("Las fechas del filtro no son válidas.");
    }

    const scopedLocationIds = selected
      ? [selected.id]
      : user.role === "ADMIN"
        ? null
        : locations.map((entry) => entry.id);

    const sales = await db.sale.findMany({
      where: {
        ...(scopedLocationIds ? { locationId: { in: scopedLocationIds } } : {}),
        ...(status === "COMPLETED" || status === "VOID" ? { status } : {}),
        ...(fromDate || toDate
          ? {
              createdAt: {
                ...(fromDate ? { gte: fromDate } : {}),
                ...(toDate ? { lte: toDate } : {}),
              },
            }
          : {}),
      },
      include: { location: true, user: true, items: true },
      orderBy: { createdAt: "desc" },
      take: 60,
    });

    const completed = sales.filter((sale) => sale.status === "COMPLETED");
    const total = completed.reduce((sum, sale) => sum + toNumber(sale.total), 0);
    const canWrite = can(user, "SALES_WRITE");

    return apiJson({
      canWrite,
      canWorkOffline: can(user, "INVENTORY_WRITE") || canWrite,
      locations: locations.map((entry) => ({
        id: entry.id,
        name: entry.name,
        canWrite: canWriteLocation(user, entry.id),
      })),
      selectedLocationId: selected?.id ?? null,
      summary: {
        completedCount: completed.length,
        total,
        averageTicket: completed.length ? total / completed.length : 0,
      },
      sales: sales.map((sale) => ({
        id: sale.id,
        code: sale.code,
        createdAt: sale.createdAt.toISOString(),
        locationId: sale.locationId,
        locationName: sale.location.name,
        userId: sale.userId,
        userName: sale.user.name,
        paymentMethod: sale.paymentMethod,
        status: sale.status,
        subtotal: toNumber(sale.subtotal),
        discount: toNumber(sale.discount),
        total: toNumber(sale.total),
        currency: sale.currency,
        customerName: sale.customerName,
        customerPhone: sale.customerPhone,
        notes: sale.notes,
        canVoid:
          sale.status === "COMPLETED" &&
          canWrite &&
          canWriteLocation(user, sale.locationId),
        items: sale.items.map((item) => ({
          id: item.id,
          itemId: item.itemId,
          name: item.name,
          sku: item.sku,
          kind: item.kind,
          quantity: item.quantity,
          unitPrice: toNumber(item.unitPrice),
          discount: toNumber(item.discount),
          lineTotal: toNumber(item.lineTotal),
        })),
      })),
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "SALES_WRITE");
    const body = await jsonBody(request);

    const locationId = trimmed(body.locationId);
    if (!locationId) throw ApiError.badRequest("Elige una sede.");
    if (!canWriteLocation(user, locationId)) {
      throw ApiError.forbidden("No tienes permiso de escritura en esa sede.");
    }

    const rawItems = body.items;
    if (!Array.isArray(rawItems)) throw ApiError.badRequest("El detalle de la venta no es válido.");

    const items: SaleRequestLine[] = rawItems
      .map((entry) => {
        const record = (entry ?? {}) as Record<string, unknown>;
        const itemId = trimmed(record.itemId);
        const quantity = Math.max(1, Math.trunc(Number(record.quantity ?? 0) || 0));
        const intake = record.intake === true;
        return { itemId, quantity, ...(intake ? { intake: true } : {}) };
      })
      .filter((entry) => entry.itemId && entry.quantity > 0);

    if (items.length === 0) throw ApiError.badRequest("Agrega al menos un ítem.");

    const result = await createSale({
      locationId,
      userId: user.id,
      customerName: optionalString(body.customerName),
      customerPhone: optionalString(body.customerPhone),
      notes: optionalString(body.notes),
      paymentMethod: parsePaymentMethod(body.paymentMethod),
      items,
    });

    if (!result.ok) {
      if (result.reason === "insufficient_stock") {
        throw ApiError.badRequest(result.detail ?? "Stock insuficiente.");
      }
      if (result.reason === "missing_items") {
        throw ApiError.badRequest(
          "Alguno de los ítems ya no está disponible. Actualiza el listado e intenta de nuevo.",
        );
      }
      if (result.reason === "empty") {
        throw ApiError.badRequest("Agrega al menos un ítem.");
      }
      throw ApiError.badRequest("No pudimos registrar la venta.");
    }

    return apiJson({
      id: result.id,
      code: result.code,
      total: result.total,
      message: `Venta ${result.code} registrada por ${formatMoney(result.total)}.`,
    });
  });
}
