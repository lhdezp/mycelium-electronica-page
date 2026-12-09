"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import {
  ensureLocationInventory,
  transferLocationStock,
  type TransferStockResult,
} from "@/lib/inventory";
import { slugify } from "@/lib/utils";
import { fail, ok, type ActionResult } from "@/lib/action-result";

export async function saveLocationAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("LOCATIONS_MANAGE");

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim() || null;
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const hours = String(formData.get("hours") ?? "").trim() || null;
  const isActive = formData.get("isActive") === "on";

  if (name.length < 2) return fail("El nombre de la sede debe tener al menos 2 caracteres.");

  if (id) {
    await db.location.update({ where: { id }, data: { name, address, phone, hours, isActive } });
  } else {
    let slug = slugify(name);
    const exists = await db.location.findUnique({ where: { slug } });
    if (exists) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    const created = await db.location.create({
      data: { name, slug, address, phone, hours, isActive },
    });
    // A new branch must be immediately sellable: give every active item its
    // availability and inventory rows for this location.
    if (isActive) await ensureLocationInventory(created.id);
  }

  revalidatePath("/admin/sedes");
  revalidatePath("/admin/inventario");
  return ok(id ? "Sede actualizada." : "Sede creada.");
}

/**
 * Moves all stock from one location to another, recording the movement on both
 * sides (TRANSFER) and an audit entry with the user who did it. The source stays
 * active; the operator can deactivate it afterwards.
 */
export async function transferLocationStockAction(formData: FormData) {
  const user = await requirePermission("LOCATIONS_MANAGE");

  const fromId = String(formData.get("fromId") ?? "");
  const toId = String(formData.get("toId") ?? "");
  if (!fromId || !toId || fromId === toId) {
    redirect("/admin/sedes?transfer=invalid");
  }

  let result: TransferStockResult;
  try {
    result = await transferLocationStock({
      fromLocationId: fromId,
      toLocationId: toId,
      userId: user.id,
      reason: "Transferencia entre sedes",
    });
  } catch (error) {
    console.error("transferLocationStock failed", error);
    return redirect("/admin/sedes?transfer=error");
  }

  // Never fail silently: the page reads this result and shows the reason.
  if (!result.ok) {
    redirect(`/admin/sedes?transfer=${result.reason}`);
  }

  await db.auditLog.create({
    data: {
      userId: user.id,
      action: "LOCATION_STOCK_TRANSFERRED",
      entity: "Location",
      entityId: fromId,
      after: {
        from: fromId,
        to: toId,
        items: result.items,
        units: result.units,
      },
    },
  });

  revalidatePath("/admin/sedes");
  revalidatePath("/admin/inventario");
  revalidatePath("/admin");
  redirect(`/admin/sedes?transfer=ok&items=${result.items}&units=${result.units}`);
}

/**
 * Deletes a location when nothing financial depends on it (no sales, no stock
 * movements, no positive stock); otherwise it is deactivated so its sales and
 * audit trail survive. Either outcome is recorded in the audit log.
 *
 * Tip: to close a branch that still holds stock, transfer the stock to another
 * location first with `transferLocationStockAction`.
 */
export async function deleteLocationAction(formData: FormData): Promise<ActionResult> {
  const user = await requirePermission("LOCATIONS_MANAGE");
  const id = String(formData.get("id") ?? "");
  if (!id) return fail("Sede inválida.");

  const location = await db.location.findUnique({ where: { id }, select: { name: true } });
  if (!location) return fail("La sede ya no existe.");

  const [sales, movements, stockLines] = await Promise.all([
    db.sale.count({ where: { locationId: id } }),
    db.stockMovement.count({ where: { locationId: id } }),
    db.inventory.count({ where: { locationId: id, quantity: { gt: 0 } } }),
  ]);

  const snapshot = { name: location.name, sales, movements, stockLines } satisfies Record<
    string,
    unknown
  >;
  const canHardDelete = sales === 0 && movements === 0 && stockLines === 0;

  if (canHardDelete) {
    try {
      await db.$transaction([
        db.location.delete({ where: { id } }),
        db.auditLog.create({
          data: {
            userId: user.id,
            action: "LOCATION_DELETED",
            entity: "Location",
            entityId: id,
            before: snapshot as unknown as Prisma.InputJsonValue,
          },
        }),
      ]);
      revalidatePath("/admin/sedes");
      revalidatePath("/admin/inventario");
      return ok("Sede eliminada.");
    } catch {
      // A sale or movement appeared between the check and the delete; fall back
      // to deactivation instead of failing the request.
    }
  }

  await db.$transaction([
    db.location.update({ where: { id }, data: { isActive: false } }),
    db.auditLog.create({
      data: {
        userId: user.id,
        action: "LOCATION_DEACTIVATED",
        entity: "Location",
        entityId: id,
        before: snapshot as unknown as Prisma.InputJsonValue,
      },
    }),
  ]);

  revalidatePath("/admin/sedes");
  revalidatePath("/admin/inventario");
  return ok("La sede tiene historial: se desactivó en lugar de eliminarse.");
}
