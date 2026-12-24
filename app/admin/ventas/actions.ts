"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission, canWriteLocation } from "@/lib/auth-helpers";
import { createSale, voidSale } from "@/lib/sales";
import { formatMoney } from "@/lib/money";
import { fail, ok, type ActionResult } from "@/lib/action-result";

export type SaleFormState = { error?: string; ok?: string };

export async function createSaleAction(
  _prev: SaleFormState,
  formData: FormData,
): Promise<SaleFormState> {
  try {
    const user = await requirePermission("SALES_WRITE");

    const locationId = String(formData.get("locationId") ?? "");
    if (!locationId) return { error: "Elige una sede." };
    if (!canWriteLocation(user, locationId)) {
      return { error: "No tienes permiso de escritura en esa sede." };
    }

    let items: { itemId: string; quantity: number; intake: boolean }[] = [];
    try {
      const parsed = JSON.parse(String(formData.get("items") ?? "[]"));
      if (!Array.isArray(parsed)) throw new Error("invalid");
      items = parsed
        .map((entry) => ({
          itemId: String(entry?.itemId ?? ""),
          quantity: Math.max(1, Math.trunc(Number(entry?.quantity ?? 0) || 0)),
          intake: entry?.intake === true,
        }))
        .filter((entry) => entry.itemId && entry.quantity > 0);
    } catch {
      return { error: "El detalle de la venta no es válido." };
    }

    if (items.length === 0) return { error: "Agrega al menos un ítem." };

    const paymentMethod = String(formData.get("paymentMethod") ?? "CASH") as
      | "CASH"
      | "TRANSFER"
      | "CARD"
      | "OTHER";

    const result = await createSale({
      locationId,
      userId: user.id,
      customerName: String(formData.get("customerName") ?? "").trim() || null,
      customerPhone: String(formData.get("customerPhone") ?? "").trim() || null,
      notes: String(formData.get("notes") ?? "").trim() || null,
      paymentMethod,
      items,
    });

    if (!result.ok) {
      if (result.reason === "insufficient_stock") {
        return { error: result.detail ?? "Stock insuficiente." };
      }
      if (result.reason === "missing_items") {
        return {
          error:
            "Alguno de los ítems ya no está disponible. Actualiza el listado e intenta de nuevo.",
        };
      }
      if (result.reason === "empty") {
        return { error: "Agrega al menos un ítem." };
      }
      return { error: "No pudimos registrar la venta." };
    }

    revalidatePath("/admin/ventas");
    revalidatePath("/admin/inventario");
    revalidatePath("/admin/servicios");
    revalidatePath("/admin");
    return { ok: `Venta ${result.code} registrada por ${formatMoney(result.total)}.` };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "No pudimos registrar la venta.",
    };
  }
}

export async function voidSaleAction(formData: FormData): Promise<ActionResult> {
  const user = await requirePermission("SALES_WRITE");
  const saleId = String(formData.get("saleId") ?? "");
  if (!saleId) return fail("Venta inválida.");

  const sale = await db.sale.findUnique({ where: { id: saleId }, select: { locationId: true } });
  if (!sale || !canWriteLocation(user, sale.locationId)) {
    return fail("No puedes anular esta venta.");
  }

  await voidSale(saleId, user.id);
  revalidatePath("/admin/ventas");
  revalidatePath("/admin/inventario");
  revalidatePath("/admin/servicios");
  revalidatePath("/admin");
  return ok("Venta anulada y stock devuelto.");
}
