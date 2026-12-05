"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { slugify } from "@/lib/utils";

export async function saveCategoryAction(formData: FormData) {
  await requirePermission("CATALOG_WRITE");
  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const sortOrder = Number(formData.get("sortOrder") ?? 0) || 0;
  const isActive = formData.get("isActive") === "on";

  if (name.length < 2) return;

  if (id) {
    await db.category.update({
      where: { id },
      data: { name, description, sortOrder, isActive },
    });
  } else {
    let slug = slugify(name);
    const exists = await db.category.findUnique({ where: { slug } });
    if (exists) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    await db.category.create({ data: { name, slug, description, sortOrder, isActive } });
  }

  revalidatePath("/admin/categorias");
  revalidatePath("/admin/catalogo");
  revalidatePath("/");
}

export async function deleteCategoryAction(formData: FormData) {
  await requirePermission("CATALOG_WRITE");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const count = await db.catalogItem.count({ where: { categoryId: id } });
  if (count > 0) {
    await db.category.update({ where: { id }, data: { isActive: false } });
  } else {
    await db.category.delete({ where: { id } });
  }

  revalidatePath("/admin/categorias");
  revalidatePath("/admin/catalogo");
  revalidatePath("/");
}
