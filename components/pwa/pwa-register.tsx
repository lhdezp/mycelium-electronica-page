"use client";

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    // In development the dev server serves chunks from stable URLs, so a
    // service worker would keep serving JS (and Server Action IDs) from an
    // earlier compile. Unregister leftover workers and drop their caches.
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) =>
          Promise.all(registrations.map((registration) => registration.unregister())),
        )
        .then(async () => {
          if (!("caches" in window)) return;
          const keys = await caches.keys();
          await Promise.all(
            keys.filter((key) => key.startsWith("mycelium-")).map((key) => caches.delete(key)),
          );
        })
        .catch(() => {
          // Nothing to clean up.
        });
      return;
    }

    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // El modo offline no está disponible; la app sigue funcionando online.
      });
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
