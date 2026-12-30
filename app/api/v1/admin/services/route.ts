import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { can, canWriteLocation } from "@/lib/auth/current-user";
import { finishServiceOrder } from "@/lib/service-orders";
import {
  accessibleLocationsWhere,
  jsonBody,
  requireStaffPermission,
  trimmed,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "SALES_READ");
    const url = new URL(request.url);
    const locationParam = (url.searchParams.get("location") ?? "").trim();
    const statusParam = (url.searchParams.get("status") ?? "").trim();
    const status =
      statusParam === "finished" || statusParam === "all" ? statusParam : "pending";
    const canWrite = can(user, "SALES_WRITE");

    const locations = await db.location.findMany({
      where: accessibleLocationsWhere(user),
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
    const selected = locations.find((entry) => entry.id === locationParam) ?? null;

    const scope = selected
      ? { locationId: { in: [selected.id] } }
      : user.role === "ADMIN"
        ? {}
        : { locationId: { in: locations.map((entry) => entry.id) } };

    const statusWhere =
      status === "pending"
        ? ({ status: "PENDING" } as const)
        : status === "finished"
          ? ({ status: "FINISHED" } as const)
          : {};

    const [orders, pendingCount, finishedCount] = await Promise.all([
      db.serviceOrder.findMany({
        where: { ...scope, ...statusWhere },
        include: {
          location: { select: { name: true } },
          sale: { select: { code: true, status: true } },
          item: { select: { name: true, sku: true } },
          createdBy: { select: { name: true } },
          finishedBy: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      db.serviceOrder.count({ where: { ...scope, status: "PENDING" } }),
      db.serviceOrder.count({ where: { ...scope, status: "FINISHED" } }),
    ]);

    return apiJson({
      canWrite,
      locations,
      selectedLocationId: selected?.id ?? null,
      status,
      counts: { pending: pendingCount, finished: finishedCount },
      orders: orders.map((order) => ({
        id: order.id,
        locationId: order.locationId,
        locationName: order.location.name,
        itemName: order.item?.name ?? null,
        itemSku: order.item?.sku ?? null,
        quantity: order.quantity,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        saleCode: order.sale.code,
        saleStatus: order.sale.status,
        createdByName: order.createdBy.name,
        createdAt: order.createdAt.toISOString(),
        status: order.status,
        finishedByName: order.finishedBy?.name ?? null,
        finishedAt: order.finishedAt ? order.finishedAt.toISOString() : null,
        canFinish:
          order.status === "PENDING" &&
          canWrite &&
          canWriteLocation(user, order.locationId),
      })),
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "SALES_WRITE");
    const body = await jsonBody(request);
    const serviceOrderId = trimmed(body.serviceOrderId);
    if (!serviceOrderId) throw ApiError.badRequest("Servicio inválido.");

    const order = await db.serviceOrder.findUnique({
      where: { id: serviceOrderId },
      select: { locationId: true },
    });
    if (!order) throw ApiError.notFound("El servicio ya no existe.");
    if (!canWriteLocation(user, order.locationId)) {
      throw ApiError.forbidden("No tienes permiso de escritura en esa sede.");
    }

    const result = await finishServiceOrder(serviceOrderId, user.id);
    if (!result.ok) {
      if (result.reason === "cancelled") {
        throw ApiError.badRequest(
          "La venta asociada fue anulada; el servicio quedó cancelado.",
        );
      }
      throw ApiError.notFound("El servicio ya no existe.");
    }

    return apiJson({
      alreadyFinished: result.alreadyFinished,
      message: result.alreadyFinished
        ? "El servicio ya estaba finalizado."
        : "Servicio marcado como finalizado.",
    });
  });
}
