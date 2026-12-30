import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { can } from "@/lib/auth/current-user";
import { slugify } from "@/lib/utils";
import { moneyToNumber, parseMoney, priceInputToCup } from "@/lib/money";
import { initializeItemLocations } from "@/lib/inventory";
import { hardDeleteCatalogItem } from "@/lib/deletion";
import {
  asBoolean,
  asString,
  optionalInt,
  optionalString,
  readMixedRequest,
  requireStaffPermission,
  toNumber,
  trimmed,
  uploadIfPresent,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

type ItemKindValue = "PRODUCT" | "SERVICE";

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "CATALOG_READ");
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim();
    const kindParam = url.searchParams.get("kind");
    const kind =
      kindParam === "PRODUCT" || kindParam === "SERVICE" ? kindParam : undefined;

    const [items, categories, suppliers, settings] = await Promise.all([
      db.catalogItem.findMany({
        where: {
          ...(kind ? { kind } : {}),
          ...(q
            ? {
                OR: [
                  { name: { contains: q, mode: "insensitive" } },
                  { sku: { contains: q, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        include: {
          category: { select: { id: true, name: true } },
          supplier: { select: { id: true, name: true } },
          images: { orderBy: { sortOrder: "asc" }, take: 1 },
          inventory: { select: { quantity: true } },
        },
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
      }),
      db.category.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true, isActive: true },
      }),
      db.supplier.findMany({
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
        select: { id: true, name: true, isActive: true },
      }),
      db.businessSettings.findUnique({
        where: { id: "singleton" },
        select: { exchangeRateCupPerUsd: true, currency: true },
      }),
    ]);

    const saleLines = items.length
      ? await db.saleItem.findMany({
          where: { itemId: { in: items.map((item) => item.id) } },
          select: { itemId: true, saleId: true },
        })
      : [];
    const salesByItem = new Map<string, Set<string>>();
    for (const line of saleLines) {
      if (!line.itemId) continue;
      const sales = salesByItem.get(line.itemId) ?? new Set<string>();
      sales.add(line.saleId);
      salesByItem.set(line.itemId, sales);
    }

    return apiJson({
      canWrite: can(user, "CATALOG_WRITE"),
      exchangeRateCupPerUsd: settings?.exchangeRateCupPerUsd ?? 1,
      currency: settings?.currency ?? "CUP",
      categories,
      suppliers,
      items: items.map((item) => ({
        id: item.id,
        kind: item.kind,
        name: item.name,
        slug: item.slug,
        sku: item.sku,
        description: item.description,
        price: toNumber(item.price),
        cost: toNumber(item.cost),
        durationMinutes: item.durationMinutes,
        warrantyDays: item.warrantyDays,
        isActive: item.isActive,
        isFeatured: item.isFeatured,
        categoryId: item.categoryId,
        supplierId: item.supplierId,
        category: item.category,
        supplier: item.supplier,
        imageUrl: item.images[0]?.url ?? null,
        stock: item.inventory.reduce((sum, entry) => sum + entry.quantity, 0),
        salesCount: salesByItem.get(item.id)?.size ?? 0,
      })),
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "CATALOG_WRITE");
    const { body, files } = await readMixedRequest(request);

    const id = trimmed(body.id);
    const name = trimmed(body.name);
    const kind: ItemKindValue = trimmed(body.kind, "PRODUCT") === "SERVICE" ? "SERVICE" : "PRODUCT";
    const sku = trimmed(body.sku).toUpperCase();
    const categoryId = trimmed(body.categoryId);
    const supplierInput = trimmed(body.supplierId);
    const description = optionalString(body.description);
    const priceCurrency = trimmed(body.priceCurrency, "CUP") === "USD" ? "USD" : "CUP";
    const settings = await db.businessSettings.findUnique({
      where: { id: "singleton" },
      select: { exchangeRateCupPerUsd: true },
    });
    const cupPerUsd = settings?.exchangeRateCupPerUsd ?? 1;
    const price = moneyToNumber(
      priceInputToCup(parseMoney(asString(body.price ?? "0")), priceCurrency, cupPerUsd),
    );
    const cost = moneyToNumber(
      priceInputToCup(parseMoney(asString(body.cost ?? "0")), priceCurrency, cupPerUsd),
    );
    const durationMinutes = optionalInt(body.durationMinutes);
    const warrantyDays = optionalInt(body.warrantyDays);
    const isActive = asBoolean(body.isActive, false);
    const isFeatured = asBoolean(body.isFeatured, false);

    if (!name || name.length < 2) throw ApiError.badRequest("El nombre es obligatorio.");
    if (!sku || sku.length < 2) throw ApiError.badRequest("El SKU es obligatorio.");
    if (!categoryId) throw ApiError.badRequest("Elige una categoría.");
    if (price < 0) throw ApiError.badRequest("El precio no puede ser negativo.");

    const category = await db.category.findUnique({ where: { id: categoryId } });
    if (!category) throw ApiError.badRequest("La categoría seleccionada no existe.");

    const supplierId = kind === "PRODUCT" ? supplierInput || null : null;
    if (supplierId) {
      const supplier = await db.supplier.findUnique({
        where: { id: supplierId },
        select: { id: true },
      });
      if (!supplier) throw ApiError.badRequest("El proveedor seleccionado no existe.");
    }

    const duplicateSku = await db.catalogItem.findFirst({
      where: { sku, ...(id ? { NOT: { id } } : {}) },
      select: { id: true },
    });
    if (duplicateSku) throw ApiError.badRequest(`Ya existe un ítem con el SKU ${sku}.`);

    let slug = slugify(name);
    const duplicateSlug = await db.catalogItem.findFirst({
      where: { slug, ...(id ? { NOT: { id } } : {}) },
      select: { id: true },
    });
    if (duplicateSlug) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;

    let imageUrl = trimmed(body.imageUrl);
    const uploaded = await uploadIfPresent(files.imageFile ?? files.file ?? null, "catalog");
    if (uploaded) imageUrl = uploaded.url;

    const data = {
      kind,
      name,
      slug,
      sku,
      categoryId,
      supplierId,
      description,
      price,
      cost,
      durationMinutes,
      warrantyDays,
      isActive,
      isFeatured,
    };

    let itemId = id;
    if (id) {
      const existing = await db.catalogItem.findUnique({ where: { id }, select: { id: true } });
      if (!existing) throw ApiError.notFound("El ítem ya no existe.");
      await db.catalogItem.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
    } else {
      const created = await db.catalogItem.create({ data });
      itemId = created.id;
      await initializeItemLocations(created.id);
    }

    if (imageUrl) {
      const existingImage = await db.itemImage.findFirst({
        where: { itemId },
        orderBy: { sortOrder: "asc" },
      });
      if (existingImage) {
        await db.itemImage.update({ where: { id: existingImage.id }, data: { url: imageUrl } });
      } else {
        await db.itemImage.create({
          data: { itemId, url: imageUrl, sortOrder: 0, alt: name },
        });
      }
    } else if (id) {
      await db.itemImage.deleteMany({ where: { itemId } });
    }

    return apiJson({ id: itemId, message: id ? "Ítem actualizado." : "Ítem creado." });
  });
}

export async function PATCH(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "CATALOG_WRITE");
    const body = await request.json().catch(() => null);
    const id = trimmed((body as Record<string, unknown> | null)?.id);
    if (!id) throw ApiError.badRequest("Ítem inválido.");
    const item = await db.catalogItem.findUnique({ where: { id }, select: { isActive: true } });
    if (!item) throw ApiError.notFound("El ítem ya no existe.");
    await db.catalogItem.update({
      where: { id },
      data: { isActive: !item.isActive, version: { increment: 1 } },
    });
    return apiJson({ message: item.isActive ? "Ítem ocultado." : "Ítem publicado." });
  });
}

export async function DELETE(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "CATALOG_WRITE");
    const url = new URL(request.url);
    let id = (url.searchParams.get("id") ?? "").trim();
    if (!id) {
      const body = await request.json().catch(() => null);
      id = trimmed((body as Record<string, unknown> | null)?.id);
    }
    if (!id) throw ApiError.badRequest("Ítem inválido.");

    const result = await hardDeleteCatalogItem(id, user.id);
    if (result.outcome === "missing") throw ApiError.notFound("El ítem ya no existe.");

    return apiJson({
      message:
        result.salesDeleted > 0
          ? `Ítem eliminado junto con ${result.salesDeleted} venta(s) asociada(s).`
          : "Ítem eliminado.",
    });
  });
}
