"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { fail, ok, type ActionResult } from "@/lib/action-result";

const PHONE_MIN_LENGTH = 5;

export async function saveSupplierAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("CATALOG_WRITE");
  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim() || null;
  const isActive = formData.get("isActive") === "on";

  if (name.length < 2) return fail("El nombre debe tener al menos 2 caracteres.");
  if (phone.length < PHONE_MIN_LENGTH) return fail("Ingresa un teléfono de contacto válido.");

  if (id) {
    await db.supplier.update({
      where: { id },
      data: { name, phone, address, isActive },
    });
  } else {
    await db.supplier.create({ data: { name, phone, address, isActive } });
  }

  revalidateCatalog();
  return ok(id ? "Proveedor actualizado." : "Proveedor creado.");
}

function revalidateCatalog() {
  revalidatePath("/admin/proveedores");
  revalidatePath("/admin/catalogo");
}

/**
 * Suppliers are referenced by catalog items, so deletion follows the same safe
 * rule as categories: hard-delete only when no item points to it, otherwise
 * deactivate it so the items keep their supplier reference and history.
 */
export async function deleteSupplierAction(formData: FormData): Promise<ActionResult> {
  const user = await requirePermission("CATALOG_WRITE");
  const id = String(formData.get("id") ?? "");
  if (!id) return fail("Proveedor inválido.");

  const supplier = await db.supplier.findUnique({
    where: { id },
    include: { _count: { select: { items: true } } },
  });
  if (!supplier) return fail("El proveedor ya no existe.");

  const snapshot = {
    name: supplier.name,
    phone: supplier.phone,
    address: supplier.address,
    items: supplier._count.items,
  } satisfies Record<string, unknown>;

  if (supplier._count.items === 0) {
    try {
      await db.$transaction([
        db.supplier.delete({ where: { id } }),
        db.auditLog.create({
          data: {
            userId: user.id,
            action: "SUPPLIER_DELETED",
            entity: "Supplier",
            entityId: id,
            before: snapshot as unknown as Prisma.InputJsonValue,
          },
        }),
      ]);
      revalidateCatalog();
      return ok("Proveedor eliminado.");
    } catch {
      // An item was attached between the check and the delete; fall back to
      // deactivation instead of failing the request.
    }
  }

  await db.$transaction([
    db.supplier.update({ where: { id }, data: { isActive: false } }),
    db.auditLog.create({
      data: {
        userId: user.id,
        action: "SUPPLIER_DEACTIVATED",
        entity: "Supplier",
        entityId: id,
        before: snapshot as unknown as Prisma.InputJsonValue,
      },
    }),
  ]);

  revalidateCatalog();
  return ok("El proveedor tiene productos: se ocultó en lugar de eliminarse.");
}
