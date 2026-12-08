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

export async function getGlobalInventoryOverview(locationIds?: string[] | null) {
  if (locationIds && locationIds.length === 0) {
    return { locations: [], rows: [], totalUnits: 0, lowCount: 0 };
  }

  const [locations, products] = await Promise.all([
    db.location.findMany({
      where: locationIds
        ? { isActive: true, id: { in: locationIds } }
        : { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    db.catalogItem.findMany({
      where: { kind: "PRODUCT", isActive: true },
      include: {
        inventory: {
          where: locationIds
            ? { locationId: { in: locationIds } }
            : { location: { isActive: true } },
          include: { location: { select: { id: true, name: true } } },
        },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const rows = products.map((item) => {
    const byLocation = locations.map((location) => {
      const entry = item.inventory.find((inv) => inv.locationId === location.id);
      return {
        locationId: location.id,
        locationName: location.name,
        quantity: entry?.quantity ?? 0,
        minQuantity: entry?.minQuantity ?? 0,
      };
    });
    const total = byLocation.reduce((sum, entry) => sum + entry.quantity, 0);
    const minTotal = byLocation.reduce((sum, entry) => sum + entry.minQuantity, 0);
    const lowLocations = byLocation.filter((entry) => entry.quantity <= entry.minQuantity).length;
    return {
      id: item.id,
      name: item.name,
      sku: item.sku,
      total,
      minTotal,
      lowLocations,
      byLocation,
    };
  });

  return {
    locations,
    rows,
    totalUnits: rows.reduce((sum, row) => sum + row.total, 0),
    lowCount: rows.filter((row) => row.lowLocations > 0 || row.total <= row.minTotal).length,
  };
}

/**
 * Backfills the per-location rows every active item needs to be sellable in a
 * single location. Existing rows are left untouched, so it is safe to run more
 * than once.
 */
export async function ensureLocationInventory(locationId: string) {
  const items = await db.catalogItem.findMany({
    where: { isActive: true },
    select: { id: true },
  });
  if (items.length === 0) return { locationItems: 0, inventory: 0 };

  const [locationItems, inventory] = await Promise.all([
    db.locationItem.createMany({
      data: items.map((item) => ({ itemId: item.id, locationId })),
      skipDuplicates: true,
    }),
    db.inventory.createMany({
      data: items.map((item) => ({ itemId: item.id, locationId, quantity: 0 })),
      skipDuplicates: true,
    }),
  ]);

  return { locationItems: locationItems.count, inventory: inventory.count };
}

/**
 * Repairs the whole catalog: every active item gets availability and inventory
 * rows for every active location. This fixes items/sedes created before those
 * rows became required and unblocks sales in those branches.
 */
export async function ensureAllInventory() {
  const locations = await db.location.findMany({
    where: { isActive: true },
    select: { id: true },
  });

  let locationItems = 0;
  let inventory = 0;
  for (const location of locations) {
    const result = await ensureLocationInventory(location.id);
    locationItems += result.locationItems;
    inventory += result.inventory;
  }

  return { locations: locations.length, locationItems, inventory };
}
