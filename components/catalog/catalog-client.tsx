"use client";

import { useMemo, useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import type { CategoryView, CatalogItemView } from "@/types/catalog";
import { CatalogCard } from "@/components/catalog/catalog-card";
import { Button } from "@/components/ui/button";

type KindFilter = "ALL" | "PRODUCT" | "SERVICE";

export function CatalogClient({
  categories,
  items,
  initialKind = "ALL",
}: {
  categories: CategoryView[];
  items: CatalogItemView[];
  initialKind?: KindFilter;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>(initialKind);
  const [category, setCategory] = useState<string>("ALL");

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return items.filter((item) => {
      if (kind !== "ALL" && item.kind !== kind) return false;
      if (category !== "ALL" && item.categoryId !== category) return false;
      if (!normalized) return true;
      return `${item.name} ${item.description ?? ""} ${item.categoryName} ${item.sku}`
        .toLowerCase()
        .includes(normalized);
    });
  }, [items, query, kind, category]);

  return (
    <div>
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar producto, servicio o categoría..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm outline-none transition focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15"
              aria-label="Buscar en el catálogo"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SlidersHorizontal className="hidden h-4 w-4 text-slate-400 sm:block" />
            {(
              [
                ["ALL", "Todo"],
                ["PRODUCT", "Productos"],
                ["SERVICE", "Servicios"],
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value}
                type="button"
                size="sm"
                variant={kind === value ? "navy" : "outline"}
                onClick={() => setKind(value)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategory("ALL")}
            className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-bold transition ${
              category === "ALL"
                ? "border-brand-blue bg-brand-blue text-white"
                : "border-slate-200 text-slate-600 hover:border-brand-blue hover:text-brand-blue"
            }`}
          >
            Todas
          </button>
          {categories
            .filter((entry) => entry.items.length > 0)
            .map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setCategory(entry.id)}
                className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-bold transition ${
                  category === entry.id
                    ? "border-brand-blue bg-brand-blue text-white"
                    : "border-slate-200 text-slate-600 hover:border-brand-blue hover:text-brand-blue"
                }`}
              >
                {entry.name}
              </button>
            ))}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {filtered.length} {filtered.length === 1 ? "resultado" : "resultados"}
        </p>
        {query || kind !== "ALL" || category !== "ALL" ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setKind("ALL");
              setCategory("ALL");
            }}
            className="text-xs font-bold text-brand-blue hover:underline"
          >
            Limpiar filtros
          </button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <p className="text-lg font-extrabold text-brand-navy">No encontramos resultados</p>
          <p className="mt-2 text-sm text-slate-500">
            Prueba con otra palabra o consúltanos directamente por WhatsApp.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <CatalogCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
