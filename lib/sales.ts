import "server-only";
import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { priceCart, type CartRequestLine } from "@/lib/cart-pricing";
import { moneyToNumber } from "@/lib/money";

export type SaleRequestLine = CartRequestLine & { intake?: boolean };

export type SaleInput = {
  locationId: string;
  userId: string;
  customerName?: string | null;
  customerPhone?: string | null;
  paymentMethod?: "CASH" | "TRANSFER" | "CARD" | "OTHER";
  notes?: string | null;
  clientOperationId?: string | null;
  items: SaleRequestLine[];
};

export type SaleResult =
  | { ok: true; id: string; code: string; total: number }
  | { ok: false; reason: "empty" | "missing_items" | "insufficient_stock"; detail?: string };

function saleCode() {
  const date = new Date();
  const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(
    date.getDate(),
  ).padStart(2, "0")}`;
  const random = randomBytes(4).toString("hex").toUpperCase();
  return `VTA-${stamp}-${random}`;
}

export async function createSale(input: SaleInput): Promise<SaleResult> {
  if (input.items.length === 0) return { ok: false, reason: "empty" };

  // Price against the selected location so stock checks match what will be decremented.
  const pricing = await priceCart(input.items, input.locationId);
  if (pricing.lines.length === 0) return { ok: false, reason: "missing_items" };

  // Only services can be intake orders; the flag is ignored for products.
  const intakeItemIds = new Set(
    input.items.filter((line) => line.intake === true).map((line) => line.itemId),
  );
  const intakeLines = pricing.lines.filter(
    (line) => line.kind === "SERVICE" && intakeItemIds.has(line.itemId),
  );

  const settings = await db.businessSettings
    .findUnique({
      where: { id: "singleton" },
      select: { currency: true, exchangeRateCupPerUsd: true },
    })
    .catch(() => null);
  const currency = settings?.currency ?? "CUP";
  const exchangeRateCupPerUsd = settings?.exchangeRateCupPerUsd ?? 1;

  const unavailable = pricing.lines.filter((line) => line.kind === "PRODUCT" && !line.inStock);
  if (unavailable.length > 0) {
    const detail = unavailable
      .map((line) => {
        if (!line.availableAtLocation) return `${line.name} no está disponible en esta sede.`;
        if (!line.hasInventory) {
          return `${line.name} no tiene inventario configurado en esta sede. Configura el stock antes de venderlo.`;
        }
        return `${line.name}: pediste ${line.quantity} y hay ${Math.max(0, line.stock)}.`;
      })
      .join(" ");
    return {
      ok: false,
      reason: "insufficient_stock",
      detail: `Stock insuficiente. ${detail}`,
    };
  }

  const run = () =>
    db.$transaction(async (tx) => {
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
          subtotal: pricing.subtotal,
          discount: pricing.discount,
          total: pricing.total,
          currency,
          exchangeRateCupPerUsd,
          items: {
            create: pricing.lines.map((line) => ({
              itemId: line.itemId,
              name: line.name,
              sku: line.sku,
              kind: line.kind,
              unitPrice: line.unitPrice,
              quantity: line.quantity,
              discount: line.discount,
              lineTotal: line.lineTotal,
            })),
          },
        },
      });

      if (intakeLines.length > 0) {
        await tx.serviceOrder.createMany({
          data: intakeLines.map((line) => ({
            locationId: input.locationId,
            saleId: sale.id,
            itemId: line.itemId,
            quantity: line.quantity,
            customerName: input.customerName ?? null,
            customerPhone: input.customerPhone ?? null,
            createdById: input.userId,
          })),
        });
      }

      for (const line of pricing.lines) {
        if (line.kind !== "PRODUCT") continue;
        // Conditional decrement: the row is only updated when enough stock remains,
        // which prevents concurrent sales from overselling.
        const updated = await tx.inventory.updateMany({
          where: {
            locationId: input.locationId,
            itemId: line.itemId,
            quantity: { gte: line.quantity },
          },
          data: { quantity: { decrement: line.quantity }, version: { increment: 1 } },
        });
        if (updated.count === 0) {
          throw new Error(`STOCK:${line.name}`);
        }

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

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const result = await run();
      return { ok: true, id: result.id, code: result.code, total: moneyToNumber(result.total) };
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("STOCK:")) {
        return { ok: false, reason: "insufficient_stock", detail: error.message.slice(6) };
      }

      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const target = error.meta?.target;
        const isCodeCollision = Array.isArray(target)
          ? target.includes("code")
          : String(target ?? "").includes("code");

        if (input.clientOperationId) {
          const existing = await db.sale.findUnique({
            where: { clientOperationId: input.clientOperationId },
            select: { id: true, code: true, total: true },
          });
          if (existing) {
            return {
              ok: true,
              id: existing.id,
              code: existing.code,
              total: moneyToNumber(existing.total),
            };
          }
        }

        if (isCodeCollision && attempt < 2) continue;
      }

      throw error;
    }
  }

  throw new Error("No pudimos generar un código de venta único.");
}

export async function voidSale(saleId: string, userId: string) {
  return db.$transaction(async (tx) => {
    const sale = await tx.sale.findUnique({ where: { id: saleId }, include: { items: true } });
    if (!sale || sale.status === "VOID") return null;

    // Claim the sale atomically so two concurrent void requests cannot restore stock twice.
    const claimed = await tx.sale.updateMany({
      where: { id: saleId, status: "COMPLETED" },
      data: { status: "VOID" },
    });
    if (claimed.count === 0) return null;

    // Pending intake services are cancelled with the sale; already finished
    // ones stay as history.
    await tx.serviceOrder.updateMany({
      where: { saleId: sale.id, status: "PENDING" },
      data: { status: "CANCELLED" },
    });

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
