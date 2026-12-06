"use client";

import type { PublicCatalog } from "@/types/catalog";
import { offlineDb } from "@/lib/offline/db";

const KEY = "public-catalog";
const TTL_MS = 10 * 60 * 1000;

export type CachedPublicCatalog = {
  catalog: PublicCatalog;
  updatedAt: number;
};

export async function readCachedCatalog(): Promise<CachedPublicCatalog | null> {
  const entry = await offlineDb().meta.get(KEY);
  const value = entry?.value as CachedPublicCatalog | undefined;
  if (!value?.catalog) return null;
  return value;
}

export async function writeCachedCatalog(catalog: PublicCatalog) {
  await offlineDb().meta.put({
    key: KEY,
    value: { catalog, updatedAt: Date.now() } satisfies CachedPublicCatalog,
  });
}

export async function refreshCachedCatalog() {
  const existing = await readCachedCatalog();
  if (existing && Date.now() - existing.updatedAt < TTL_MS) return existing;
  if (typeof navigator !== "undefined" && !navigator.onLine) return existing;

  const response = await fetch("/api/catalog", { cache: "no-store" });
  if (!response.ok) return existing;

  const catalog = (await response.json()) as PublicCatalog;
  await writeCachedCatalog(catalog);
  return { catalog, updatedAt: Date.now() } satisfies CachedPublicCatalog;
}
