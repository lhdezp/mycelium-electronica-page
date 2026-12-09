"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { slugify } from "@/lib/utils";
import { deleteCatalogItem } from "@/lib/deletion";
import { fail, ok, type ActionResult } from "@/lib/action-result";

export async function saveCategoryAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("CATALOG_WRITE");
  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const sortOrder = Number(formData.get("sortOrder") ?? 0) || 0;
  const isActive = formData.get("isActive") === "on";

  if (name.length < 2) return fail("El nombre debe tener al menos 2 caracteres.");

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
  return ok(id ? "Categoría actualizada." : "Categoría creada.");
}

function revalidateCatalog() {
  revalidatePath("/admin/categorias");
  revalidatePath("/admin/catalogo");
  revalidatePath("/");
}

/**
 * Safe deletion: when the category still has items it is deactivated (items and
 * their history stay untouched); it is hard-deleted only when empty. Every call
 * records the operation and the user in the audit log.
 */
export async function deleteCategoryAction(formData: FormData): Promise<ActionResult> {
  const user = await requirePermission("CATALOG_WRITE");
  const id = String(formData.get("id") ?? "");
  if (!id) return fail("Categoría inválida.");

  const category = await db.category.findUnique({
    where: { id },
    include: { _count: { select: { items: true } } },
  });
  if (!category) return fail("La categoría ya no existe.");

  const snapshot = {
    name: category.name,
    slug: category.slug,
    items: category._count.items,
  } satisfies Record<string, unknown>;

  if (category._count.items === 0) {
    try {
      await db.$transaction([
        db.category.delete({ where: { id } }),
        db.auditLog.create({
          data: {
            userId: user.id,
            action: "CATEGORY_DELETED",
            entity: "Category",
            entityId: id,
            before: snapshot as unknown as Prisma.InputJsonValue,
          },
        }),
      ]);
      revalidateCatalog();
      return ok("Categoría eliminada.");
    } catch {
      // An item was attached between the check and the delete; fall back to
      // deactivation instead of failing the request.
    }
  }

  await db.$transaction([
    db.category.update({ where: { id }, data: { isActive: false } }),
    db.auditLog.create({
      data: {
        userId: user.id,
        action: "CATEGORY_DEACTIVATED",
        entity: "Category",
        entityId: id,
        before: snapshot as unknown as Prisma.InputJsonValue,
      },
    }),
  ]);

  revalidateCatalog();
  return ok("La categoría tiene ítems: se desactivó en lugar de eliminarse.");
}

/**
 * Cascade deletion: applies the safe product rule to every item in the category.
 * Items without sales/stock history are hard-deleted; the rest are deactivated
 * so their sales and audit trail survive. The category is hard-deleted only when
 * it ends up empty, otherwise it is deactivated.
 */
export async function deleteCategoryCascadeAction(formData: FormData): Promise<ActionResult> {
  const user = await requirePermission("CATALOG_WRITE");
  const id = String(formData.get("id") ?? "");
  if (!id) return fail("Categoría inválida.");

  const category = await db.category.findUnique({
    where: { id },
    include: { items: { select: { id: true, name: true, sku: true } } },
  });
  if (!category) return fail("La categoría ya no existe.");

  for (const item of category.items) {
    await deleteCatalogItem(item.id, user.id);
  }

  const remaining = await db.catalogItem.count({ where: { categoryId: id } });
  const snapshot = {
    name: category.name,
    slug: category.slug,
    items: category.items.map((item) => ({ id: item.id, name: item.name, sku: item.sku })),
  } satisfies Record<string, unknown>;

  if (remaining === 0) {
    await db.$transaction([
      db.category.delete({ where: { id } }),
      db.auditLog.create({
        data: {
          userId: user.id,
          action: "CATEGORY_CASCADE_DELETED",
          entity: "Category",
          entityId: id,
          before: snapshot as unknown as Prisma.InputJsonValue,
        },
      }),
    ]);
  } else {
    await db.$transaction([
      db.category.update({ where: { id }, data: { isActive: false } }),
      db.auditLog.create({
        data: {
          userId: user.id,
          action: "CATEGORY_CASCADE_DEACTIVATED",
          entity: "Category",
          entityId: id,
          before: snapshot as unknown as Prisma.InputJsonValue,
        },
      }),
    ]);
  }

  revalidateCatalog();
  return ok("Categoría eliminada con sus ítems.");
}
