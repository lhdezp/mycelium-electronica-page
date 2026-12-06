import "server-only";
import { db } from "@/lib/db";
import type { StockMovementType } from "@prisma/client";

export type StockResult =
  | { ok: true; quantity: number; version: number }
  | { ok: false; reason: "conflict"; currentQuantity: number; currentVersion: number }
  | { ok: false; reason: "not_found" };

type AdjustInput = {
  locationId: string;
  itemId: string;
  userId: string;
  quantity: number;
  type?: StockMovementType;
  reason?: string | null;
  reference?: string | null;
  saleId?: string | null;
  expectedVersion?: number | null;
  absolute?: boolean;
};

export async function adjustStock(input: AdjustInput): Promise<StockResult> {
  return db.$transaction(async (tx) => {
    const existing = await tx.inventory.findUnique({
      where: { locationId_itemId: { locationId: input.locationId, itemId: input.itemId } },
    });

    if (existing && input.expectedVersion != null && existing.version !== input.expectedVersion) {
      return {
        ok: false as const,
        reason: "conflict" as const,
        currentQuantity: existing.quantity,
        currentVersion: existing.version,
      };
    }

    const current = existing?.quantity ?? 0;
    const next = input.absolute ? Math.max(0, input.quantity) : Math.max(0, current + input.quantity);
    const delta = next - current;

    if (existing) {
      // Include the version in the WHERE clause so concurrent writers cannot
      // silently overwrite each other (lost update / offline sync conflict).
      const updated = await tx.inventory.updateMany({
        where:
          input.expectedVersion != null
            ? { id: existing.id, version: input.expectedVersion }
            : { id: existing.id },
        data: { quantity: next, version: { increment: 1 } },
      });

      if (updated.count === 0) {
        const fresh = await tx.inventory.findUnique({ where: { id: existing.id } });
        return {
          ok: false as const,
          reason: "conflict" as const,
          currentQuantity: fresh?.quantity ?? current,
          currentVersion: fresh?.version ?? existing.version,
        };
      }
    } else {
      await tx.inventory.create({
        data: {
          locationId: input.locationId,
          itemId: input.itemId,
          quantity: next,
          version: 1,
        },
      });
    }

    if (delta !== 0) {
      await tx.stockMovement.create({
        data: {
          locationId: input.locationId,
          itemId: input.itemId,
          userId: input.userId,
          type: input.type ?? "ADJUSTMENT",
          quantity: delta,
          reason: input.reason ?? null,
          reference: input.reference ?? null,
          saleId: input.saleId ?? null,
        },
      });
    }

    return { ok: true as const, quantity: next, version: (existing?.version ?? 0) + 1 };
  });
}

export async function setStockAbsolute(input: Omit<AdjustInput, "absolute" | "quantity"> & {
  quantity: number;
}) {
  return adjustStock({ ...input, absolute: true });
}

/**
 * Creates the per-location rows a new catalog item needs to be sellable and
 * visible in every active branch. Safe to call more than once.
 */
export async function initializeItemLocations(itemId: string) {
  const locations = await db.location.findMany({
    where: { isActive: true },
    select: { id: true },
  });
  if (locations.length === 0) return;

  await db.locationItem.createMany({
    data: locations.map((location) => ({ itemId, locationId: location.id })),
    skipDuplicates: true,
  });
  await db.inventory.createMany({
    data: locations.map((location) => ({
      itemId,
      locationId: location.id,
      quantity: 0,
    })),
    skipDuplicates: true,
  });
}
