"use client";

import { offlineDb, type PendingOperation } from "@/lib/offline/db";

type SyncResponse = {
  results: {
    operationId: string;
    status: "synced" | "conflict" | "error";
    error?: string;
    serverState?: Record<string, unknown>;
    result?: Record<string, unknown>;
  }[];
};

type BootstrapData = {
  locations: { id: string; name: string; canWrite: boolean }[];
  items: {
    id: string;
    name: string;
    sku: string;
    kind: "PRODUCT" | "SERVICE";
    price: number;
    category: string;
  }[];
  inventory: {
    locationId: string;
    itemId: string;
    quantity: number;
    minQuantity?: number;
    version: number;
  }[];
  prices: {
    locationId: string;
    itemId: string;
    price: number | null;
    isAvailable: boolean;
  }[];
  discounts: {
    id: string;
    name: string;
    type: "PERCENT" | "FIXED";
    value: number;
    minQuantity: number;
    priority: number;
    stackable: boolean;
    isActive: boolean;
    startsAt: string | null;
    endsAt: string | null;
    itemIds: string[];
  }[];
  serviceOrders: {
    id: string;
    locationId: string;
    itemName: string;
    sku: string;
    quantity: number;
    customerName: string | null;
    customerPhone: string | null;
    saleCode: string;
    createdByName: string;
    createdAt: string;
  }[];
};

export async function cacheBootstrap() {
  const response = await fetch("/api/admin/offline/bootstrap", { cache: "no-store" });
  if (!response.ok) throw new Error("No pudimos descargar los datos para offline.");

  const data = (await response.json()) as BootstrapData;

  const db = offlineDb();
  await db.transaction(
    "rw",
    [db.locations, db.catalog, db.inventory, db.prices, db.discounts, db.serviceOrders, db.meta],
    async () => {
      await db.locations.clear();
      await db.catalog.clear();
      await db.inventory.clear();
      await db.prices.clear();
      await db.discounts.clear();
      await db.serviceOrders.clear();

      await db.locations.bulkPut(data.locations);
      await db.catalog.bulkPut(data.items);
      await db.serviceOrders.bulkPut(
        (data.serviceOrders ?? []).map((entry) => ({
          ...entry,
          createdAt: new Date(entry.createdAt).getTime(),
        })),
      );
      await db.inventory.bulkPut(
        data.inventory.map((entry) => ({
          key: `${entry.locationId}:${entry.itemId}`,
          locationId: entry.locationId,
          itemId: entry.itemId,
          quantity: entry.quantity,
          minQuantity: entry.minQuantity ?? 0,
          version: entry.version,
          updatedAt: Date.now(),
        })),
      );
      await db.prices.bulkPut(
        data.prices.map((entry) => ({
          key: `${entry.locationId}:${entry.itemId}`,
          locationId: entry.locationId,
          itemId: entry.itemId,
          price: entry.price,
          isAvailable: entry.isAvailable,
        })),
      );
      await db.discounts.bulkPut(
        data.discounts.map((discount) => ({
          ...discount,
          startsAt: discount.startsAt ? new Date(discount.startsAt).getTime() : null,
          endsAt: discount.endsAt ? new Date(discount.endsAt).getTime() : null,
        })),
      );
      await db.meta.put({ key: "lastBootstrap", value: Date.now() });
    },
  );

  return data;
}

export async function enqueueOperation(
  type: PendingOperation["type"],
  payload: Record<string, unknown>,
) {
  const db = offlineDb();
  const { newOperationId } = await import("@/lib/offline/db");
  const operation: PendingOperation = {
    operationId: newOperationId(),
    type,
    payload,
    status: "pending",
    createdAt: Date.now(),
    serverResult: null,
  };
  await db.operations.put(operation);
  return operation;
}

export async function pendingOperations() {
  const db = offlineDb();
  return db.operations
    .where("status")
    .anyOf("pending", "conflict", "failed")
    .reverse()
    .sortBy("createdAt");
}

export async function cancelOperation(operationId: string) {
  const db = offlineDb();
  await db.operations.delete(operationId);
}

/**
 * Applies a delta to a cached inventory row without touching the server. Used
 * to keep the offline stock honest while operations are still queued.
 */
export async function adjustCachedQuantity(locationId: string, itemId: string, delta: number) {
  const db = offlineDb();
  const key = `${locationId}:${itemId}`;
  const current = await db.inventory.get(key);
  const next = Math.max(0, (current?.quantity ?? 0) + delta);
  await db.inventory.put({
    key,
    locationId,
    itemId,
    quantity: next,
    minQuantity: current?.minQuantity ?? 0,
    version: current?.version ?? 0,
    updatedAt: Date.now(),
  });
  return next;
}

export async function syncPending(onProgress?: (message: string) => void) {
  const db = offlineDb();
  const operations = await db.operations.where("status").equals("pending").toArray();
  if (operations.length === 0) return { synced: 0, conflicts: 0, errors: 0 };

  onProgress?.(`Sincronizando ${operations.length} operación(es)...`);

  const response = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      operations: operations.map((operation) => ({
        operationId: operation.operationId,
        type: operation.type,
        payload: operation.payload,
      })),
    }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error ?? "La sincronización falló.");
  }

  const data = (await response.json()) as SyncResponse;
  let synced = 0;
  let conflicts = 0;
  let errors = 0;

  for (const result of data.results) {
    if (result.status === "synced") {
      synced += 1;
      await db.operations.update(result.operationId, {
        status: "synced",
        error: null,
        serverResult: result.result ?? null,
      });
    } else if (result.status === "conflict") {
      conflicts += 1;
      await db.operations.update(result.operationId, {
        status: "conflict",
        error: result.error ?? "Conflicto de datos.",
        serverState: result.serverState ?? null,
      });
    } else {
      errors += 1;
      await db.operations.update(result.operationId, {
        status: "failed",
        error: result.error ?? "Error al sincronizar.",
      });
    }
  }

  await db.meta.put({ key: "lastSync", value: Date.now() });
  onProgress?.(`Sincronizado: ${synced} · Conflictos: ${conflicts} · Errores: ${errors}`);
  return { synced, conflicts, errors };
}

export async function resolveConflict(
  operationId: string,
  resolution: "retry_with_server_version" | "discard",
  serverVersion?: number,
) {
  const db = offlineDb();
  const operation = await db.operations.get(operationId);
  if (!operation) return;

  if (resolution === "discard") {
    await db.operations.update(operationId, { status: "synced", error: "Descartado por el usuario." });
    return;
  }

  await db.operations.update(operationId, {
    status: "pending",
    error: null,
    payload: {
      ...operation.payload,
      ...(serverVersion != null ? { baseVersion: serverVersion } : {}),
    },
  });
}
