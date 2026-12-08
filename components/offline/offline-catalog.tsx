"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import type { PublicCatalog } from "@/types/catalog";
import { readCachedCatalog, refreshCachedCatalog } from "@/lib/offline/catalog-cache";
import { Price } from "@/components/currency/price";
import { Badge } from "@/components/ui/badge";

export function OfflineCatalog() {
  const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    readCachedCatalog()
      .then((cached) => {
        if (cancelled) return;
        if (cached) {
          setCatalog(cached.catalog);
          setUpdatedAt(cached.updatedAt);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function retry() {
    setLoading(true);
    const result = await refreshCachedCatalog().catch(() => null);
    if (result) {
      setCatalog(result.catalog);
      setUpdatedAt(result.updatedAt);
    }
    setLoading(false);
  }

  if (loading) {
    return (
      <p className="mt-8 text-center text-sm text-slate-400">Cargando catálogo guardado...</p>
    );
  }

  if (!catalog || catalog.items.length === 0) {
    return (
      <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <p className="text-sm font-bold text-brand-navy">No hay catálogo guardado todavía.</p>
        <p className="mt-2 text-sm text-slate-500">
          Visita la página principal con conexión al menos una vez para descargarlo.
        </p>
        <button
          type="button"
          onClick={retry}
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 px-4 text-xs font-bold text-brand-navy"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="mt-8 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-500">
          {catalog.items.length} ítems
          {updatedAt
            ? ` · actualizado ${new Date(updatedAt).toLocaleDateString("es-419")}`
            : null}
        </p>
        <button
          type="button"
          onClick={retry}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-blue hover:underline"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Actualizar
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {catalog.items.map((item) => (
          <Link
            key={item.id}
            href={item.kind === "SERVICE" ? `/servicio/${item.slug}` : `/producto/${item.slug}`}
            className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-brand-blue/40"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-extrabold text-brand-navy">{item.name}</p>
              <Badge tone={item.kind === "SERVICE" ? "green" : "blue"}>
                {item.kind === "SERVICE" ? "Servicio" : "Producto"}
              </Badge>
            </div>
            <p className="mt-1 text-[11px] uppercase tracking-wide text-slate-400">
              {item.categoryName}
            </p>
            <Price cents={item.price} className="mt-2 text-base font-bold text-brand-navy" />
          </Link>
        ))}
      </div>
    </div>
  );
}
