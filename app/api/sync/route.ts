import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser, can, canWriteLocation } from "@/lib/auth-helpers";
import { syncSchema } from "@/lib/validation";
import { adjustStock } from "@/lib/inventory";
import { createSale, voidSale } from "@/lib/sales";
import { finishServiceOrder } from "@/lib/service-orders";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Result =
  | { operationId: string; status: "synced"; result: Record<string, unknown> }
  | {
      operationId: string;
      status: "conflict";
      error: string;
      serverState: Record<string, unknown>;
    }
  | { operationId: string; status: "error"; error: string };

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });

  let operations: ReturnType<typeof syncSchema.parse>["operations"];
  try {
    operations = syncSchema.parse(await request.json()).operations;
  } catch {
    return Response.json({ error: "El lote de sincronización no es válido." }, { status: 400 });
  }

  const results: Result[] = [];

  for (const operation of operations) {
    const receipt = await db.syncReceipt.findUnique({
      where: { operationId: operation.operationId },
    });
    if (receipt) {
      results.push({
        operationId: operation.operationId,
        status: "synced",
        result: (receipt.result as Record<string, unknown>) ?? {},
      });
      continue;
    }

    if (operation.type === "STOCK_ADJUSTMENT") {
      const permission = can(user, "INVENTORY_WRITE");
      if (!permission) {
        results.push({
          operationId: operation.operationId,
          status: "error",
          error: "No tienes permiso para ajustar inventario.",
        });
        continue;
      }

      const payload = operation.payload;
      if (!canWriteLocation(user, payload.locationId)) {
        results.push({
          operationId: operation.operationId,
          status: "error",
          error: "No tienes permiso de escritura en esa sede.",
        });
        continue;
      }

      const item = await db.catalogItem.findUnique({ where: { id: payload.itemId } });
      if (!item) {
        results.push({
          operationId: operation.operationId,
          status: "error",
          error: "El ítem ya no existe.",
        });
        continue;
      }

      const adjusted = await adjustStock({
        locationId: payload.locationId,
        itemId: payload.itemId,
        userId: user.id,
        quantity: payload.quantity,
        absolute: true,
        expectedVersion: payload.baseVersion ?? null,
        type: "ADJUSTMENT",
        reason: payload.reason ?? "Ajuste offline",
        reference: operation.operationId,
      });

      if (!adjusted.ok) {
        if (adjusted.reason === "conflict") {
          results.push({
            operationId: operation.operationId,
            status: "conflict",
            error: `${item.name}: el stock cambió en el servidor.`,
            serverState: {
              itemId: payload.itemId,
              locationId: payload.locationId,
              currentQuantity: adjusted.currentQuantity,
              currentVersion: adjusted.currentVersion,
              requestedQuantity: payload.quantity,
            },
          });
        } else {
          results.push({
            operationId: operation.operationId,
            status: "error",
            error: "No encontramos el inventario del ítem.",
          });
        }
        continue;
      }

      const result = { quantity: adjusted.quantity, version: adjusted.version };
      await db.syncReceipt.create({
        data: {
          operationId: operation.operationId,
          userId: user.id,
          type: "STOCK_ADJUSTMENT",
          payload: payload as unknown as Prisma.InputJsonValue,
          result,
        },
      });
      results.push({ operationId: operation.operationId, status: "synced", result });
      continue;
    }

    if (operation.type === "VOID_SALE") {
      if (!can(user, "SALES_WRITE")) {
        results.push({
          operationId: operation.operationId,
          status: "error",
          error: "No tienes permiso para anular ventas.",
        });
        continue;
      }

      const sale = await db.sale.findUnique({
        where: { id: operation.payload.saleId },
        select: { id: true, code: true, locationId: true, status: true },
      });
      if (!sale) {
        results.push({
          operationId: operation.operationId,
          status: "error",
          error: "La venta ya no existe.",
        });
        continue;
      }
      if (!canWriteLocation(user, sale.locationId)) {
        results.push({
          operationId: operation.operationId,
          status: "error",
          error: "No tienes permiso de escritura en esa sede.",
        });
        continue;
      }

      // Idempotent: voiding an already voided sale is a success, so a retried
      // operation never restores stock twice.
      if (sale.status !== "VOID") await voidSale(sale.id, user.id);

      results.push({
        operationId: operation.operationId,
        status: "synced",
        result: { saleId: sale.id, code: sale.code, status: "VOID" },
      });
      continue;
    }

    if (operation.type === "FINISH_SERVICE_ORDER") {
      if (!can(user, "SALES_WRITE")) {
        results.push({
          operationId: operation.operationId,
          status: "error",
          error: "No tienes permiso para finalizar servicios.",
        });
        continue;
      }

      const order = await db.serviceOrder.findUnique({
        where: { id: operation.payload.serviceOrderId },
        select: { id: true, locationId: true },
      });
      if (!order) {
        results.push({
          operationId: operation.operationId,
          status: "error",
          error: "El servicio ya no existe.",
        });
        continue;
      }
      if (!canWriteLocation(user, order.locationId)) {
        results.push({
          operationId: operation.operationId,
          status: "error",
          error: "No tienes permiso de escritura en esa sede.",
        });
        continue;
      }

      const finished = await finishServiceOrder(order.id, user.id);
      if (!finished.ok) {
        results.push({
          operationId: operation.operationId,
          status: "error",
          error:
            finished.reason === "cancelled"
              ? "La venta asociada fue anulada; el servicio quedó cancelado."
              : "El servicio ya no existe.",
        });
        continue;
      }

      // Idempotent like VOID_SALE: no receipt needed, retries converge to FINISHED.
      results.push({
        operationId: operation.operationId,
        status: "synced",
        result: { serviceOrderId: order.id, status: "FINISHED" },
      });
      continue;
    }

    if (!can(user, "SALES_WRITE")) {
      results.push({
        operationId: operation.operationId,
        status: "error",
        error: "No tienes permiso para registrar ventas.",
      });
      continue;
    }

    const payload = operation.payload;
    if (!canWriteLocation(user, payload.locationId)) {
      results.push({
        operationId: operation.operationId,
        status: "error",
        error: "No tienes permiso de escritura en esa sede.",
      });
      continue;
    }

    const existingSale = await db.sale.findUnique({
      where: { clientOperationId: operation.operationId },
      select: { id: true, code: true, total: true },
    });
    if (existingSale) {
      const result = {
        saleId: existingSale.id,
        code: existingSale.code,
        total: existingSale.total,
      };
      await db.syncReceipt.upsert({
        where: { operationId: operation.operationId },
        update: {},
        create: {
          operationId: operation.operationId,
          userId: user.id,
          type: "SALE",
          payload: payload as unknown as Prisma.InputJsonValue,
          result,
        },
      });
      results.push({ operationId: operation.operationId, status: "synced", result });
      continue;
    }

    const sale = await createSale({
      locationId: payload.locationId,
      userId: user.id,
      customerName: payload.customerName ?? null,
      customerPhone: payload.customerPhone ?? null,
      paymentMethod: payload.paymentMethod,
      notes: payload.notes ?? null,
      clientOperationId: operation.operationId,
      items: payload.items,
    });

    if (!sale.ok) {
      if (sale.reason === "insufficient_stock") {
        results.push({
          operationId: operation.operationId,
          status: "conflict",
          error: sale.detail ?? "Stock insuficiente.",
          serverState: { reason: sale.reason },
        });
      } else {
        results.push({
          operationId: operation.operationId,
          status: "error",
          error: "No pudimos registrar la venta.",
        });
      }
      continue;
    }

    const result = { saleId: sale.id, code: sale.code, total: sale.total };
    await db.syncReceipt.upsert({
      where: { operationId: operation.operationId },
      update: {},
      create: {
        operationId: operation.operationId,
        userId: user.id,
        type: "SALE",
        payload: payload as unknown as Prisma.InputJsonValue,
        result,
      },
    });
    results.push({ operationId: operation.operationId, status: "synced", result });
  }

  return Response.json({ results });
}
