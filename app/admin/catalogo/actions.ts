"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { slugify } from "@/lib/utils";
import { moneyToNumber, parseMoney, priceInputToCup } from "@/lib/money";
import { isCloudinaryConfigured, uploadImageBuffer } from "@/lib/cloudinary";
import { initializeItemLocations } from "@/lib/inventory";
import { hardDeleteCatalogItem } from "@/lib/deletion";
import { fail, ok, type ActionResult } from "@/lib/action-result";

const MAX_IMAGE_BYTES = 3.5 * 1024 * 1024;

export type ItemFormState = { error?: string; ok?: boolean };

function optionalInt(value: FormDataEntryValue | null) {
  if (!value || !String(value).trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

export async function saveItemAction(
  _prev: ItemFormState,
  formData: FormData,
): Promise<ItemFormState> {
  try {
    await requirePermission("CATALOG_WRITE");

    const id = String(formData.get("id") ?? "").trim();
    const name = String(formData.get("name") ?? "").trim();
    const kind = String(formData.get("kind") ?? "PRODUCT") as "PRODUCT" | "SERVICE";
    const sku = String(formData.get("sku") ?? "").trim().toUpperCase();
    const categoryId = String(formData.get("categoryId") ?? "").trim();
    const supplierIdInput = String(formData.get("supplierId") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim() || null;
    const priceCurrency = String(formData.get("priceCurrency") ?? "CUP") === "USD" ? "USD" : "CUP";
    const settings = await db.businessSettings.findUnique({
      where: { id: "singleton" },
      select: { exchangeRateCupPerUsd: true },
    });
    const cupPerUsd = settings?.exchangeRateCupPerUsd ?? 1;
    const price = moneyToNumber(
      priceInputToCup(parseMoney(String(formData.get("price") ?? "0")), priceCurrency, cupPerUsd),
    );
    const cost = moneyToNumber(
      priceInputToCup(parseMoney(String(formData.get("cost") ?? "0")), priceCurrency, cupPerUsd),
    );
    const durationMinutes = optionalInt(formData.get("durationMinutes"));
    const warrantyDays = optionalInt(formData.get("warrantyDays"));
    const isActive = formData.get("isActive") === "on";
    const isFeatured = formData.get("isFeatured") === "on";

    if (!name || name.length < 2) return { error: "El nombre es obligatorio." };
    if (!sku || sku.length < 2) return { error: "El SKU es obligatorio." };
    if (!categoryId) return { error: "Elige una categoría." };
    if (price < 0) return { error: "El precio no puede ser negativo." };

    const category = await db.category.findUnique({ where: { id: categoryId } });
    if (!category) return { error: "La categoría seleccionada no existe." };

    // Suppliers only apply to products; a service always stores null so the
    // relation never keeps a stale supplier after switching kind.
    const supplierId = kind === "PRODUCT" ? supplierIdInput || null : null;
    if (supplierId) {
      const supplier = await db.supplier.findUnique({
        where: { id: supplierId },
        select: { id: true },
      });
      if (!supplier) return { error: "El proveedor seleccionado no existe." };
    }

    const duplicateSku = await db.catalogItem.findFirst({
      where: { sku, ...(id ? { NOT: { id } } : {}) },
      select: { id: true },
    });
    if (duplicateSku) return { error: `Ya existe un ítem con el SKU ${sku}.` };

    let slug = slugify(name);
    const duplicateSlug = await db.catalogItem.findFirst({
      where: { slug, ...(id ? { NOT: { id } } : {}) },
      select: { id: true },
    });
    if (duplicateSlug) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;

    let imageUrl = String(formData.get("imageUrl") ?? "").trim();
    const imageFile = formData.get("imageFile");
    if (imageFile instanceof File && imageFile.size > 0) {
      if (!imageFile.type.startsWith("image/")) {
        return { error: "La imagen debe ser un archivo de imagen." };
      }
      if (imageFile.size > MAX_IMAGE_BYTES) {
        return { error: "La imagen supera los 3.5 MB." };
      }
      if (!isCloudinaryConfigured()) {
        return {
          error: "Cloudinary no está configurado. No se puede guardar la imagen.",
        };
      }
      const uploaded = await uploadImageBuffer(
        Buffer.from(await imageFile.arrayBuffer()),
        "mycelium/catalogo",
      );
      imageUrl = uploaded.url;
    }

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
      await db.catalogItem.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
    } else {
      const created = await db.catalogItem.create({ data });
      itemId = created.id;
      await initializeItemLocations(created.id);
    }

    if (imageUrl) {
      const existing = await db.itemImage.findFirst({ where: { itemId }, orderBy: { sortOrder: "asc" } });
      if (existing) {
        await db.itemImage.update({ where: { id: existing.id }, data: { url: imageUrl } });
      } else {
        await db.itemImage.create({ data: { itemId, url: imageUrl, sortOrder: 0, alt: name } });
      }
    } else if (id) {
      await db.itemImage.deleteMany({ where: { itemId } });
    }

    revalidatePath("/admin/catalogo");
    revalidatePath("/");
    redirect("/admin/catalogo?ok=1");
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "digest" in error &&
      String((error as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")
    ) {
      throw error;
    }
    return {
      error:
        error instanceof Error && error.message
          ? error.message
          : "No pudimos guardar el ítem.",
    };
  }
}

export async function toggleItemAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("CATALOG_WRITE");
  const id = String(formData.get("id") ?? "");
  const item = await db.catalogItem.findUnique({ where: { id }, select: { isActive: true } });
  if (!item) return fail("El ítem ya no existe.");
  await db.catalogItem.update({
    where: { id },
    data: { isActive: !item.isActive, version: { increment: 1 } },
  });
  revalidatePath("/admin/catalogo");
  revalidatePath("/");
  return ok(item.isActive ? "Ítem ocultado." : "Ítem publicado.");
}

export async function deleteItemAction(formData: FormData): Promise<ActionResult> {
  const user = await requirePermission("CATALOG_WRITE");
  const id = String(formData.get("id") ?? "");
  if (!id) return fail("Ítem inválido.");

  // Hard delete: the item goes away together with every sale that includes it
  // and its stock movements. The audit entry keeps the deleted snapshot.
  const result = await hardDeleteCatalogItem(id, user.id);
  if (result.outcome === "missing") return fail("El ítem ya no existe.");

  revalidatePath("/admin/catalogo");
  revalidatePath("/admin/categorias");
  revalidatePath("/admin/ventas");
  revalidatePath("/admin/actividad");
  revalidatePath("/");
  return ok(
    result.salesDeleted > 0
      ? `Ítem eliminado junto con ${result.salesDeleted} venta(s) asociada(s).`
      : "Ítem eliminado.",
  );
}
