"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission, canWriteLocation } from "@/lib/auth-helpers";
import { finishServiceOrder } from "@/lib/service-orders";
import { fail, ok, type ActionResult } from "@/lib/action-result";

export async function finishServiceOrderAction(formData: FormData): Promise<ActionResult> {
  const user = await requirePermission("SALES_WRITE");
  const serviceOrderId = String(formData.get("serviceOrderId") ?? "");
  if (!serviceOrderId) return fail("Servicio inválido.");

  const order = await db.serviceOrder.findUnique({
    where: { id: serviceOrderId },
    select: { locationId: true },
  });
  if (!order) return fail("El servicio ya no existe.");
  if (!canWriteLocation(user, order.locationId)) {
    return fail("No tienes permiso de escritura en esa sede.");
  }

  const result = await finishServiceOrder(serviceOrderId, user.id);
  if (!result.ok) {
    if (result.reason === "cancelled") {
      return fail("La venta asociada fue anulada; el servicio quedó cancelado.");
    }
    return fail("El servicio ya no existe.");
  }

  revalidatePath("/admin/servicios");
  revalidatePath("/admin");
  return ok(
    result.alreadyFinished ? "El servicio ya estaba finalizado." : "Servicio marcado como finalizado.",
  );
}
