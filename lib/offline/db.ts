"use client";

import Dexie, { type Table } from "dexie";

export type PendingOperation = {
  operationId: string;
  type: "STOCK_ADJUSTMENT" | "SALE";
  payload: Record<string, unknown>;
  status: "pending" | "conflict" | "failed" | "synced";
  createdAt: number;
  error?: string | null;
  serverState?: Record<string, unknown> | null;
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
  version: number;
  updatedAt: number;
};

export type CachedLocation = {
  id: string;
  name: string;
  canWrite: boolean;
};

export type MetaEntry = { key: string; value: unknown };

class MyceliumOfflineDB extends Dexie {
  operations!: Table<PendingOperation, string>;
  catalog!: Table<CachedCatalogItem, string>;
  inventory!: Table<CachedInventory, string>;
  locations!: Table<CachedLocation, string>;
  meta!: Table<MetaEntry, string>;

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
    this.version(2).stores({
      operations: "operationId, status, type, createdAt",
      catalog: "id, name, sku, kind",
      inventory: "key, locationId, itemId",
      locations: "id",
      meta: "key",
    }).upgrade(async (tx) => {
      await tx.table("catalog").clear();
      await tx.table("meta").clear();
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
