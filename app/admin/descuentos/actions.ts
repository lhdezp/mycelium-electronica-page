"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { fail, ok, type ActionResult } from "@/lib/action-result";

function dateOrNull(value: FormDataEntryValue | null) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function saveDiscountAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("CATALOG_WRITE");

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const type = String(formData.get("type") ?? "PERCENT") as "PERCENT" | "FIXED";
  const value = Math.max(0, Math.trunc(Number(formData.get("value") ?? 0) || 0));
  const minQuantity = Math.max(1, Math.trunc(Number(formData.get("minQuantity") ?? 1) || 1));
  const priority = Math.trunc(Number(formData.get("priority") ?? 0) || 0);
  const stackable = formData.get("stackable") === "on";
  const isActive = formData.get("isActive") === "on";
  const startsAt = dateOrNull(formData.get("startsAt"));
  const endsAt = dateOrNull(formData.get("endsAt"));
  const itemIds = formData.getAll("itemIds").map(String).filter(Boolean);

  if (name.length < 2) return fail("El nombre debe tener al menos 2 caracteres.");
  if (type === "PERCENT" && value > 100) {
    return fail("Un descuento porcentual no puede superar el 100%.");
  }
  if (startsAt && endsAt && endsAt < startsAt) {
    return fail("La fecha de fin no puede ser anterior a la de inicio.");
  }

  const data = {
    name,
    description,
    type,
    value,
    minQuantity,
    priority,
    stackable,
    isActive,
    startsAt,
    endsAt,
  };

  let groupId = id;
  if (id) {
    await db.discountGroup.update({ where: { id }, data });
    await db.discountGroupItem.deleteMany({ where: { groupId: id } });
  } else {
    const created = await db.discountGroup.create({ data });
    groupId = created.id;
  }

  if (itemIds.length > 0) {
    await db.discountGroupItem.createMany({
      data: itemIds.map((itemId) => ({ groupId, itemId })),
      skipDuplicates: true,
    });
  }

  revalidatePath("/admin/descuentos");
  revalidatePath("/admin/catalogo");
  revalidatePath("/");
  return ok(id ? "Descuento actualizado." : "Descuento creado.");
}

export async function deleteDiscountAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("CATALOG_WRITE");
  const id = String(formData.get("id") ?? "");
  if (!id) return fail("Descuento inválido.");
  await db.discountGroup.delete({ where: { id } });
  revalidatePath("/admin/descuentos");
  revalidatePath("/");
  return ok("Descuento eliminado.");
}
