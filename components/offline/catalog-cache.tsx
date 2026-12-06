"use client";

import { useEffect } from "react";
import { refreshCachedCatalog } from "@/lib/offline/catalog-cache";

/**
 * Keeps a copy of the public catalog in IndexedDB so it can be shown from
 * `/offline` without a connection.
 */
export function CatalogCache() {
  useEffect(() => {
    refreshCachedCatalog().catch(() => undefined);
  }, []);

  return null;
}
