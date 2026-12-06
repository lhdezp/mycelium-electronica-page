import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { priceCart, type CartRequestLine } from "@/lib/cart-pricing";

export type SaleInput = {
  locationId: string;
  userId: string;
  customerName?: string | null;
  customerPhone?: string | null;
  paymentMethod?: "CASH" | "TRANSFER" | "CARD" | "OTHER";
  notes?: string | null;
  clientOperationId?: string | null;
  items: CartRequestLine[];
};

export type SaleResult =
  | { ok: true; id: string; code: string; totalCents: number }
  | { ok: false; reason: "empty" | "missing_items" | "insufficient_stock"; detail?: string };

function saleCode() {
  const date = new Date();
  const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(
    date.getDate(),
  ).padStart(2, "0")}`;
  const random = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `VTA-${stamp}-${random}`;
}

export async function createSale(input: SaleInput): Promise<SaleResult> {
  if (input.items.length === 0) return { ok: false, reason: "empty" };

  const pricing = await priceCart(input.items);
  if (pricing.lines.length === 0) return { ok: false, reason: "missing_items" };

  const settings = await db.businessSettings
    .findUnique({
      where: { id: "singleton" },
      select: { currency: true, exchangeRateCupPerUsd: true },
    })
    .catch(() => null);
  const currency = settings?.currency ?? "CUP";
  const exchangeRateCupPerUsd = settings?.exchangeRateCupPerUsd ?? 1;

  const unavailable = pricing.lines.find((line) => line.kind === "PRODUCT" && !line.inStock);
  if (unavailable) {
    return {
      ok: false,
      reason: "insufficient_stock",
      detail: `Stock insuficiente de ${unavailable.name}.`,
    };
  }

  try {
    const result = await db.$transaction(async (tx) => {
      const inventoryEntries = await tx.inventory.findMany({
        where: {
          locationId: input.locationId,
          itemId: { in: pricing.lines.filter((line) => line.kind === "PRODUCT").map((line) => line.itemId) },
        },
      });
      const inventoryMap = new Map(inventoryEntries.map((entry) => [entry.itemId, entry]));

      for (const line of pricing.lines) {
        if (line.kind !== "PRODUCT") continue;
        const entry = inventoryMap.get(line.itemId);
        if (!entry || entry.quantity < line.quantity) {
          throw new Error(`STOCK:${line.name}`);
        }
      }

      const sale = await tx.sale.create({
        data: {
          code: saleCode(),
          locationId: input.locationId,
          userId: input.userId,
          customerName: input.customerName ?? null,
          customerPhone: input.customerPhone ?? null,
          paymentMethod: input.paymentMethod ?? "CASH",
          notes: input.notes ?? null,
          clientOperationId: input.clientOperationId ?? null,
          subtotalCents: pricing.subtotalCents,
          discountCents: pricing.discountCents,
          totalCents: pricing.totalCents,
          currency,
          exchangeRateCupPerUsd,
          items: {
            create: pricing.lines.map((line) => ({
              itemId: line.itemId,
              name: line.name,
              sku: line.sku,
              kind: line.kind,
              unitPriceCents: line.unitPriceCents,
              quantity: line.quantity,
              discountCents: line.discountCents,
              lineTotalCents: line.lineTotalCents,
            })),
          },
        },
      });

      for (const line of pricing.lines) {
        if (line.kind !== "PRODUCT") continue;
        await tx.inventory.update({
          where: { locationId_itemId: { locationId: input.locationId, itemId: line.itemId } },
          data: { quantity: { decrement: line.quantity }, version: { increment: 1 } },
        });

        await tx.stockMovement.create({
          data: {
            locationId: input.locationId,
            itemId: line.itemId,
            userId: input.userId,
            type: "SALE",
            quantity: -line.quantity,
            reason: `Venta ${sale.code}`,
            reference: sale.code,
            saleId: sale.id,
          },
        });
      }

      return sale;
    });

    return { ok: true, id: result.id, code: result.code, totalCents: result.totalCents };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("STOCK:")) {
      return { ok: false, reason: "insufficient_stock", detail: error.message.slice(6) };
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002" &&
      input.clientOperationId
    ) {
      const existing = await db.sale.findUnique({
        where: { clientOperationId: input.clientOperationId },
        select: { id: true, code: true, totalCents: true },
      });
      if (existing) {
        return {
          ok: true,
          id: existing.id,
          code: existing.code,
          totalCents: existing.totalCents,
        };
      }
    }
    throw error;
  }
}

export async function voidSale(saleId: string, userId: string) {
  return db.$transaction(async (tx) => {
    const sale = await tx.sale.findUnique({ where: { id: saleId }, include: { items: true } });
    if (!sale || sale.status === "VOID") return null;

    await tx.sale.update({ where: { id: saleId }, data: { status: "VOID" } });

    for (const item of sale.items) {
      if (item.kind !== "PRODUCT" || !item.itemId) continue;
      await tx.inventory.upsert({
        where: { locationId_itemId: { locationId: sale.locationId, itemId: item.itemId } },
        update: { quantity: { increment: item.quantity }, version: { increment: 1 } },
        create: {
          locationId: sale.locationId,
          itemId: item.itemId,
          quantity: item.quantity,
        },
      });
      await tx.stockMovement.create({
        data: {
          locationId: sale.locationId,
          itemId: item.itemId,
          userId,
          type: "RETURN",
          quantity: item.quantity,
          reason: `Anulación ${sale.code}`,
          reference: sale.code,
          saleId: sale.id,
        },
      });
    }

    return sale;
  });
}
