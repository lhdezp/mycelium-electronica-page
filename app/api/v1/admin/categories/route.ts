import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { can } from "@/lib/auth/current-user";
import { slugify } from "@/lib/utils";
import { deleteCatalogItem } from "@/lib/deletion";
import {
  asBoolean,
  asInt,
  jsonBody,
  optionalString,
  requireStaffPermission,
  trimmed,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "CATALOG_READ");
    const categories = await db.category.findMany({
      include: { _count: { select: { items: true } } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    return apiJson({
      canWrite: can(user, "CATALOG_WRITE"),
      categories: categories.map((category) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
        description: category.description,
        sortOrder: category.sortOrder,
        isActive: category.isActive,
        itemsCount: category._count.items,
      })),
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "CATALOG_WRITE");
    const body = await jsonBody(request);
    const id = trimmed(body.id);
    const name = trimmed(body.name);
    const description = optionalString(body.description);
    const sortOrder = asInt(body.sortOrder, 0);
    const isActive = asBoolean(body.isActive, false);

    if (name.length < 2) throw ApiError.badRequest("El nombre debe tener al menos 2 caracteres.");

    if (id) {
      const existing = await db.category.findUnique({ where: { id }, select: { id: true } });
      if (!existing) throw ApiError.notFound("La categoría ya no existe.");
      await db.category.update({
        where: { id },
        data: { name, description, sortOrder, isActive },
      });
    } else {
      let slug = slugify(name);
      const exists = await db.category.findUnique({ where: { slug }, select: { id: true } });
      if (exists) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
      await db.category.create({ data: { name, slug, description, sortOrder, isActive } });
    }

    return apiJson({ message: id ? "Categoría actualizada." : "Categoría creada." });
  });
}

export async function DELETE(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "CATALOG_WRITE");
    const url = new URL(request.url);
    let id = (url.searchParams.get("id") ?? "").trim();
    let cascade = url.searchParams.get("mode") === "cascade";
    if (!id) {
      const body = await request.json().catch(() => ({}));
      const record = (body ?? {}) as Record<string, unknown>;
      id = trimmed(record.id);
      if (record.mode === "cascade") cascade = true;
    }
    if (!id) throw ApiError.badRequest("Categoría inválida.");

    if (cascade) {
      const category = await db.category.findUnique({
        where: { id },
        include: { items: { select: { id: true, name: true, sku: true } } },
      });
      if (!category) throw ApiError.notFound("La categoría ya no existe.");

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

      return apiJson({ message: "Categoría eliminada con sus ítems." });
    }

    const category = await db.category.findUnique({
      where: { id },
      include: { _count: { select: { items: true } } },
    });
    if (!category) throw ApiError.notFound("La categoría ya no existe.");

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
        return apiJson({ message: "Categoría eliminada." });
      } catch {
        // An item was attached between the check and the delete; deactivate below.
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

    return apiJson({ message: "La categoría tiene ítems: se desactivó en lugar de eliminarse." });
  });
}
