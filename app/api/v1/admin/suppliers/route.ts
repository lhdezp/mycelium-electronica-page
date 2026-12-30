import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { can } from "@/lib/auth/current-user";
import {
  asBoolean,
  jsonBody,
  optionalString,
  requireStaffPermission,
  trimmed,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "CATALOG_READ");
    const suppliers = await db.supplier.findMany({
      include: { _count: { select: { items: true } } },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    });
    return apiJson({
      canWrite: can(user, "CATALOG_WRITE"),
      suppliers: suppliers.map((supplier) => ({
        id: supplier.id,
        name: supplier.name,
        phone: supplier.phone,
        address: supplier.address,
        isActive: supplier.isActive,
        itemsCount: supplier._count.items,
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
    const phone = trimmed(body.phone);
    const address = optionalString(body.address);
    const isActive = asBoolean(body.isActive, false);

    if (name.length < 2) throw ApiError.badRequest("El nombre debe tener al menos 2 caracteres.");
    if (phone.length < 5) throw ApiError.badRequest("Ingresa un teléfono de contacto válido.");

    if (id) {
      const existing = await db.supplier.findUnique({ where: { id }, select: { id: true } });
      if (!existing) throw ApiError.notFound("El proveedor ya no existe.");
      await db.supplier.update({ where: { id }, data: { name, phone, address, isActive } });
    } else {
      await db.supplier.create({ data: { name, phone, address, isActive } });
    }

    return apiJson({ message: id ? "Proveedor actualizado." : "Proveedor creado." });
  });
}

export async function DELETE(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "CATALOG_WRITE");
    const url = new URL(request.url);
    let id = (url.searchParams.get("id") ?? "").trim();
    if (!id) {
      const body = await request.json().catch(() => ({}));
      id = trimmed((body as Record<string, unknown> | null)?.id);
    }
    if (!id) throw ApiError.badRequest("Proveedor inválido.");

    const supplier = await db.supplier.findUnique({
      where: { id },
      include: { _count: { select: { items: true } } },
    });
    if (!supplier) throw ApiError.notFound("El proveedor ya no existe.");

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
        return apiJson({ message: "Proveedor eliminado." });
      } catch {
        // An item was attached between the check and the delete; deactivate below.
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

    return apiJson({ message: "El proveedor tiene productos: se ocultó en lugar de eliminarse." });
  });
}
