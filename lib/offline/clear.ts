"use client";

import { offlineDb } from "@/lib/offline/db";

const CACHE_PREFIX = "mycelium-";

/**
 * Removes every trace of offline/admin data from the current device:
 * IndexedDB (queued operations, cached catalog/inventory) and the
 * service-worker caches that may hold admin pages or Cloudinary images.
 */
export async function clearOfflineData() {
  if (typeof window === "undefined") return;

  try {
    await offlineDb().delete();
  } catch {
    // IndexedDB may be unavailable (private mode, blocked storage).
  }

  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX))
          .map((key) => caches.delete(key)),
      );
    }
  } catch {
    // Cache API may be unavailable.
  }

  try {
    const keys = Object.keys(localStorage).filter((key) =>
      key.startsWith(`${CACHE_PREFIX}`),
    );
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // Storage may be blocked.
  }
}
