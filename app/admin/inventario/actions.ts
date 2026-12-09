"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission, canWriteLocation } from "@/lib/auth-helpers";
import {
  adjustStock,
  ensureAllInventory,
  ensureLocationInventory,
} from "@/lib/inventory";
import { fail, ok, type ActionResult } from "@/lib/action-result";

export async function adjustInventoryAction(formData: FormData): Promise<ActionResult> {
  const user = await requirePermission("INVENTORY_WRITE");

  const locationId = String(formData.get("locationId") ?? "");
  const itemId = String(formData.get("itemId") ?? "");
  const quantity = Math.trunc(Number(formData.get("quantity") ?? 0) || 0);
  const reason = String(formData.get("reason") ?? "").trim() || null;
  const mode = String(formData.get("mode") ?? "set");

  if (!locationId || !itemId) return fail("Faltan datos del ajuste.");
  if (!canWriteLocation(user, locationId)) {
    return fail("No tienes permiso de escritura en esta sede.");
  }

  const item = await db.catalogItem.findUnique({ where: { id: itemId } });
  if (!item) return fail("El ítem ya no existe.");

  await adjustStock({
    locationId,
    itemId,
    userId: user.id,
    quantity,
    absolute: mode === "set",
    type: mode === "set" ? "ADJUSTMENT" : "ADJUSTMENT",
    reason: reason ?? (mode === "set" ? "Ajuste manual de inventario" : "Movimiento manual"),
  });

  revalidatePath("/admin/inventario");
  revalidatePath("/admin");
  return ok("Inventario actualizado.");
}

export async function repairInventoryAction(): Promise<ActionResult> {
  const user = await requirePermission("INVENTORY_WRITE");

  // Makes sure every active item has availability + inventory rows in the
  // locations the user can write. Admins repair every active location; workers
  // only their writable branches so the action cannot touch other locations.
  if (user.role === "ADMIN") {
    await ensureAllInventory();
  } else {
    const writable = user.locations.filter((location) => location.canWrite);
    if (writable.length === 0) {
      return fail("No tienes sedes con permiso de escritura para reparar.");
    }
    for (const location of writable) {
      await ensureLocationInventory(location.id);
    }
  }

  revalidatePath("/admin/inventario");
  revalidatePath("/admin/ventas");
  revalidatePath("/admin");
  return ok("Inventario reparado.");
}
