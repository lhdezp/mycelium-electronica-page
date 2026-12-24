"use client";

import Dexie, { type Table } from "dexie";

export type PendingOperationType =
  | "STOCK_ADJUSTMENT"
  | "SALE"
  | "VOID_SALE"
  | "FINISH_SERVICE_ORDER";

export type PendingOperation = {
  operationId: string;
  type: PendingOperationType;
  payload: Record<string, unknown>;
  status: "pending" | "conflict" | "failed" | "synced";
  createdAt: number;
  error?: string | null;
  serverState?: Record<string, unknown> | null;
  serverResult?: Record<string, unknown> | null;
};

export type CachedCatalogItem = {
  id: string;
  name: string;
  sku: string;
  kind: "PRODUCT" | "SERVICE";
  price: number;
  category: string;
};

export type CachedInventory = {
  key: string;
  locationId: string;
  itemId: string;
  quantity: number;
  minQuantity?: number;
  version: number;
  updatedAt: number;
};

export type CachedLocation = {
  id: string;
  name: string;
  canWrite: boolean;
};

export type CachedPrice = {
  key: string;
  locationId: string;
  itemId: string;
  price: number | null;
  isAvailable: boolean;
};

export type CachedDiscount = {
  id: string;
  name: string;
  type: "PERCENT" | "FIXED";
  value: number;
  minQuantity: number;
  priority: number;
  stackable: boolean;
  isActive: boolean;
  startsAt: number | null;
  endsAt: number | null;
  itemIds: string[];
};

export type CachedServiceOrder = {
  id: string;
  locationId: string;
  itemName: string;
  sku: string;
  quantity: number;
  customerName: string | null;
  customerPhone: string | null;
  saleCode: string;
  createdByName: string;
  createdAt: number;
};

export type MetaEntry = { key: string; value: unknown };

class MyceliumOfflineDB extends Dexie {
  operations!: Table<PendingOperation, string>;
  catalog!: Table<CachedCatalogItem, string>;
  inventory!: Table<CachedInventory, string>;
  locations!: Table<CachedLocation, string>;
  prices!: Table<CachedPrice, string>;
  discounts!: Table<CachedDiscount, string>;
  meta!: Table<MetaEntry, string>;
  serviceOrders!: Table<CachedServiceOrder, string>;

  constructor() {
    super("mycelium-offline");
    this.version(1).stores({
      operations: "operationId, status, type, createdAt",
      catalog: "id, name, sku, kind",
      inventory: "key, locationId, itemId",
      locations: "id",
      meta: "key",
    });
    // v2: priceCents -> price (pesos). Data is refreshed via bootstrap.
    this.version(2)
      .stores({
        operations: "operationId, status, type, createdAt",
        catalog: "id, name, sku, kind",
        inventory: "key, locationId, itemId",
        locations: "id",
        meta: "key",
      })
      .upgrade(async (tx) => {
        await tx.table("catalog").clear();
        await tx.table("meta").clear();
      });
    // v3: cache per-location prices and discounts so offline totals match the
    // server, and store the server result of synced operations (needed to void
    // an offline sale after it is synced).
    this.version(3)
      .stores({
        operations: "operationId, status, type, createdAt",
        catalog: "id, name, sku, kind",
        inventory: "key, locationId, itemId",
        locations: "id",
        prices: "key, locationId, itemId",
        discounts: "id",
        meta: "key",
      })
      .upgrade(async (tx) => {
        await tx.table("meta").delete("lastBootstrap");
      });
    // v4: cache pending intake service orders per branch so they can be
    // finished offline.
    this.version(4).stores({
      operations: "operationId, status, type, createdAt",
      catalog: "id, name, sku, kind",
      inventory: "key, locationId, itemId",
      locations: "id",
      prices: "key, locationId, itemId",
      discounts: "id",
      meta: "key",
      serviceOrders: "id, locationId, createdAt",
    });
  }
}

let instance: MyceliumOfflineDB | null = null;

export function offlineDb() {
  if (typeof window === "undefined") {
    throw new Error("La base offline solo está disponible en el navegador.");
  }
  if (!instance) instance = new MyceliumOfflineDB();
  return instance;
}

export function newOperationId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `op-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
