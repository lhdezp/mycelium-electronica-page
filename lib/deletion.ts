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
