"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { ensureLocationInventory } from "@/lib/inventory";
import { slugify } from "@/lib/utils";

export async function saveLocationAction(formData: FormData) {
  await requirePermission("LOCATIONS_MANAGE");

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim() || null;
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const hours = String(formData.get("hours") ?? "").trim() || null;
  const isActive = formData.get("isActive") === "on";

  if (name.length < 2) return;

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
}

export async function deleteLocationAction(formData: FormData) {
  await requirePermission("LOCATIONS_MANAGE");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const [sales, inventory] = await Promise.all([
    db.sale.count({ where: { locationId: id } }),
    db.inventory.count({ where: { locationId: id } }),
  ]);

  if (sales > 0 || inventory > 0) {
    await db.location.update({ where: { id }, data: { isActive: false } });
  } else {
    await db.location.delete({ where: { id } });
  }

  revalidatePath("/admin/sedes");
  revalidatePath("/admin/inventario");
}
