import "server-only";
import { db } from "@/lib/db";

export type FinishServiceOrderResult =
  | { ok: true; alreadyFinished: boolean }
  | { ok: false; reason: "not_found" | "cancelled" };

/**
 * Marks a pending service order as finished. Idempotent: finishing an order
 * that is already finished succeeds without overwriting the original
 * finisher, and an order whose sale was voided cannot be finished.
 */
export async function finishServiceOrder(
  serviceOrderId: string,
  userId: string,
): Promise<FinishServiceOrderResult> {
  return db.$transaction(async (tx) => {
    const order = await tx.serviceOrder.findUnique({
      where: { id: serviceOrderId },
      select: { id: true, status: true },
    });
    if (!order) return { ok: false, reason: "not_found" };
    if (order.status === "CANCELLED") return { ok: false, reason: "cancelled" };
    if (order.status === "FINISHED") return { ok: true, alreadyFinished: true };

    const now = new Date();
    // Guarded update: a concurrent finish or sale void must not be overwritten.
    const updated = await tx.serviceOrder.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: { status: "FINISHED", finishedAt: now, finishedById: userId },
    });

    if (updated.count === 0) {
      const fresh = await tx.serviceOrder.findUnique({
        where: { id: order.id },
        select: { status: true },
      });
      if (fresh?.status === "FINISHED") return { ok: true, alreadyFinished: true };
      if (fresh?.status === "CANCELLED") return { ok: false, reason: "cancelled" };
      return { ok: false, reason: "not_found" };
    }

    await tx.auditLog.create({
      data: {
        userId,
        action: "SERVICE_ORDER_FINISHED",
        entity: "ServiceOrder",
        entityId: order.id,
        before: { status: "PENDING" },
        after: { status: "FINISHED", finishedAt: now.toISOString() },
      },
    });

    return { ok: true, alreadyFinished: false };
  });
}
