import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export type DeleteCatalogItemOutcome = "deleted" | "deactivated" | "missing";

export type DeleteCatalogItemResult = {
  id: string;
  name: string;
  outcome: DeleteCatalogItemOutcome;
};

/**
 * Removes a catalog item without ever touching its financial history.
 *
 * - Sales are preserved: `SaleItem` stores a denormalized snapshot (name, SKU,
 *   price) and its `itemId` is cleared by the `SetNull` relation, so past sales
 *   and reports stay intact.
 * - The item is hard-deleted only when it has no sales and no stock movements.
 *   Otherwise it is deactivated, so the stock-movement audit trail survives.
 * - Every call writes an `AuditLog` row recording the operation and the user who
 *   performed it, even if the user is later removed (`userId` is `SetNull`).
 */
export async function deleteCatalogItem(
  itemId: string,
  userId: string,
): Promise<DeleteCatalogItemResult> {
  const item = await db.catalogItem.findUnique({
    where: { id: itemId },
    include: {
      inventory: { include: { location: { select: { name: true } } } },
      _count: { select: { saleItems: true, stockMovements: true } },
    },
  });

  if (!item) return { id: itemId, name: "", outcome: "missing" };

  const snapshot = {
    name: item.name,
    sku: item.sku,
    kind: item.kind,
    price: item.price.toString(),
    sales: item._count.saleItems,
    stockMovements: item._count.stockMovements,
    qtyByLocation: Object.fromEntries(
      item.inventory.map((entry) => [entry.location.name, entry.quantity] as const),
    ),
  } satisfies Record<string, unknown>;

  const canHardDelete = item._count.saleItems === 0 && item._count.stockMovements === 0;

  if (canHardDelete) {
    try {
      await db.$transaction([
        db.catalogItem.delete({ where: { id: itemId } }),
        db.auditLog.create({
          data: {
            userId,
            action: "PRODUCT_DELETED",
            entity: "CatalogItem",
            entityId: itemId,
            before: snapshot as unknown as Prisma.InputJsonValue,
          },
        }),
      ]);
      return { id: itemId, name: item.name, outcome: "deleted" };
    } catch {
      // A concurrent reference appeared after the check; fall back to the safe
      // deactivation path below instead of failing the whole request.
    }
  }

  await db.$transaction([
    db.catalogItem.update({
      where: { id: itemId },
      data: { isActive: false, version: { increment: 1 } },
    }),
    db.auditLog.create({
      data: {
        userId,
        action: "PRODUCT_DEACTIVATED",
        entity: "CatalogItem",
        entityId: itemId,
        before: snapshot as unknown as Prisma.InputJsonValue,
      },
    }),
  ]);

  return { id: itemId, name: item.name, outcome: "deactivated" };
}

export type HardDeleteCatalogItemResult = {
  id: string;
  name: string;
  outcome: "deleted" | "missing";
  salesDeleted: number;
  stockMovementsDeleted: number;
};

/**
 * Deletes a catalog item together with every sale that includes it.
 *
 * The user accepted losing reporting history here, so the item's sales, their
 * lines and its stock movements are removed. Stock is NOT restored (that is
 * what voiding a sale is for); an audit entry keeps a snapshot of the deleted
 * item, the affected sale codes/totals and the movement count.
 *
 * Constraints that block a plain delete are cleared first:
 * - `SaleItem.itemId` is `SetNull`, so linked sales are deleted explicitly
 *   (their lines cascade) instead of leaving orphaned reporting rows.
 * - `StockMovement.itemId` is `Restrict`, so the item's movements must go.
 *
 * A sale or movement created between the read and the transaction makes the
 * item delete fail with a foreign-key error; the loop re-reads and retries.
 */
export async function hardDeleteCatalogItem(
  itemId: string,
  userId: string,
): Promise<HardDeleteCatalogItemResult> {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const item = await db.catalogItem.findUnique({
      where: { id: itemId },
      include: {
        inventory: { include: { location: { select: { name: true } } } },
        saleItems: { select: { saleId: true } },
        _count: { select: { stockMovements: true } },
      },
    });

    if (!item) {
      return {
        id: itemId,
        name: "",
        outcome: "missing",
        salesDeleted: 0,
        stockMovementsDeleted: 0,
      };
    }

    const saleIds = [...new Set(item.saleItems.map((line) => line.saleId))];
    const sales = saleIds.length
      ? await db.sale.findMany({
          where: { id: { in: saleIds } },
          select: { code: true, total: true, currency: true },
        })
      : [];

    const snapshot = {
      name: item.name,
      sku: item.sku,
      kind: item.kind,
      price: item.price.toString(),
      sales: sales.map((sale) => ({
        code: sale.code,
        total: sale.total.toString(),
        currency: sale.currency,
      })),
      stockMovements: item._count.stockMovements,
      qtyByLocation: Object.fromEntries(
        item.inventory.map((entry) => [entry.location.name, entry.quantity] as const),
      ),
    } satisfies Record<string, unknown>;

    try {
      const [movements, deletedSales] = await db.$transaction([
        db.stockMovement.deleteMany({ where: { itemId } }),
        db.sale.deleteMany({ where: { id: { in: saleIds } } }),
        db.catalogItem.delete({ where: { id: itemId } }),
        db.auditLog.create({
          data: {
            userId,
            action: "PRODUCT_DELETED",
            entity: "CatalogItem",
            entityId: itemId,
            before: snapshot as unknown as Prisma.InputJsonValue,
          },
        }),
      ]);

      return {
        id: itemId,
        name: item.name,
        outcome: "deleted",
        salesDeleted: deletedSales.count,
        stockMovementsDeleted: movements.count,
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        // The item disappeared in parallel (another admin deleted it).
        if (error.code === "P2025") {
          return {
            id: itemId,
            name: "",
            outcome: "missing",
            salesDeleted: 0,
            stockMovementsDeleted: 0,
          };
        }
        // A sale or movement appeared after the read. Re-read and retry.
        if (error.code === "P2003" && attempt < maxAttempts) continue;
      }
      throw error;
    }
  }

  throw new Error("No pudimos eliminar el ítem: cambió mientras lo borrábamos.");
}
