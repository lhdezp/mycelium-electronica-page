"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Plus, RefreshCw, Search, ShoppingCart, Trash2 } from "lucide-react";
import { createSaleAction, type SaleFormState } from "@/app/admin/ventas/actions";
import { formatMoney } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type SaleItem = {
  id: string;
  name: string;
  sku: string;
  kind: "PRODUCT" | "SERVICE";
  price: number;
  stock: number;
};

type Line = { itemId: string; quantity: number; intake: boolean };
type PricingStatus = "idle" | "loading" | "ready" | "error";

const initialState: SaleFormState = {};

export function SaleForm({
  locations,
  items,
}: {
  locations: { id: string; name: string }[];
  items: SaleItem[];
}) {
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [lines, setLines] = useState<Line[]>([]);
  const [query, setQuery] = useState("");
  const [pricing, setPricing] = useState<{
    signature: string;
    total: number;
    discount: number;
  } | null>(null);
  const [pricingError, setPricingError] = useState<string | null>(null);
  const [pricingTick, setPricingTick] = useState(0);
  const [stockMap, setStockMap] = useState<Record<string, number>>(() =>
    Object.fromEntries(items.map((item) => [item.id, item.stock])),
  );

  const [state, formAction, pending] = useActionState(
    async (previous: SaleFormState, formData: FormData) => {
      const result = await createSaleAction(previous, formData);
      if (result.ok) {
        setLines([]);
        setPricing(null);
        setPricingError(null);
      }
      return result;
    },
    initialState,
  );

  const itemMap = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return items.slice(0, 12);
    return items
      .filter((item) =>
        `${item.name} ${item.sku}`.toLowerCase().includes(normalized),
      )
      .slice(0, 20);
  }, [items, query]);

  const signature = lines.map((line) => `${line.itemId}:${line.quantity}`).join("|");
  const hasLines = lines.length > 0;
  const pricingStatus: PricingStatus = !hasLines
    ? "idle"
    : pricing?.signature === signature
      ? "ready"
      : pricingError === signature
        ? "error"
        : "loading";
  const displayedPricing = pricingStatus === "ready" ? pricing : null;
  const canSubmit = hasLines && pricingStatus !== "error" && !pending;

  useEffect(() => {
    if (!hasLines) return;
    let cancelled = false;
    fetch("/api/cart/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: lines.map((line) => ({ itemId: line.itemId, quantity: line.quantity })),
      }),
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data) {
          setPricing({ signature, total: data.total, discount: data.discount });
          setPricingError(null);
        } else {
          setPricingError(signature);
        }
      })
      .catch(() => {
        if (!cancelled) setPricingError(signature);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, hasLines, pricingTick]);

  useEffect(() => {
    // Keep the displayed stock in sync with the fresh server-side item list.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStockMap(Object.fromEntries(items.map((item) => [item.id, item.stock])));
  }, [items]);

  useEffect(() => {
    if (!locationId) return;
    let cancelled = false;
    fetch(`/api/admin/inventory/stock?locationId=${encodeURIComponent(locationId)}`, {
      cache: "no-store",
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { stock?: Record<string, number> } | null) => {
        if (!cancelled && data?.stock) setStockMap(data.stock);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [locationId]);

  function addItem(itemId: string) {
    setPricing(null);
    setPricingError(null);
    setLines((current) => {
      const existing = current.find((line) => line.itemId === itemId);
      if (existing) {
        return current.map((line) =>
          line.itemId === itemId ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [...current, { itemId, quantity: 1, intake: false }];
    });
  }

  function toggleIntake(itemId: string, intake: boolean) {
    setLines((current) =>
      current.map((line) => (line.itemId === itemId ? { ...line, intake } : line)),
    );
  }

  function updateQuantity(itemId: string, quantity: number) {
    setPricing(null);
    setPricingError(null);
    setLines((current) =>
      quantity <= 0
        ? current.filter((line) => line.itemId !== itemId)
        : current.map((line) => (line.itemId === itemId ? { ...line, quantity } : line)),
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.3fr_1fr] lg:items-start">
      <div className="min-w-0 space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar producto o servicio por nombre o SKU"
              className="h-11 w-full rounded-xl border border-slate-200 pl-10 pr-3 text-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15"
            />
          </div>
          <div className="mt-3 grid max-h-72 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => addItem(item.id)}
                className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-left text-xs hover:border-brand-blue hover:bg-brand-blue/5"
              >
                <span className="min-w-0">
                  <span className="block truncate font-bold text-brand-navy">{item.name}</span>
                  <span className="text-[10px] text-slate-400">
                    {item.kind === "SERVICE" ? "Servicio" : `Stock ${stockMap[item.id] ?? 0}`} · {item.sku}
                  </span>
                </span>
                <span className="shrink-0 font-bold text-brand-blue">
                  {formatMoney(item.price)}
                </span>
              </button>
            ))}
            {filtered.length === 0 ? (
              <p className="col-span-full py-6 text-center text-xs text-slate-500">
                No encontramos ítems.
              </p>
            ) : null}
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-extrabold text-brand-navy">Detalle de la venta</h2>
          </div>
          {lines.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-5 py-10 text-center text-sm text-slate-500">
              <ShoppingCart className="h-8 w-8 text-slate-300" />
              Agrega ítems desde el buscador.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lines.map((line) => {
                const item = itemMap.get(line.itemId);
                if (!item) return null;
                return (
                  <li key={line.itemId} className="flex min-w-0 items-center gap-2 px-4 py-3 sm:gap-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-brand-navy">{item.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {formatMoney(item.price)} c/u
                        {item.kind === "PRODUCT" && line.quantity > (stockMap[item.id] ?? 0)
                          ? ` · stock ${stockMap[item.id] ?? 0}`
                          : ""}
                      </p>
                      {item.kind === "SERVICE" ? (
                        <label
                          className="mt-1 inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-600"
                          title="El equipo ingresa a la sede y la prestación queda pendiente hasta finalizarla"
                        >
                          <input
                            type="checkbox"
                            checked={line.intake}
                            onChange={(event) => toggleIntake(line.itemId, event.target.checked)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-brand-blue"
                          />
                          Servicio de ingreso
                        </label>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center rounded-lg border border-slate-200">
                      <button
                        type="button"
                        onClick={() => updateQuantity(line.itemId, line.quantity - 1)}
                        className="px-2 py-1 text-slate-500"
                        aria-label="Restar"
                      >
                        -
                      </button>
                      <span className="min-w-8 text-center text-xs font-bold">{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(line.itemId, line.quantity + 1)}
                        className="px-2 py-1 text-slate-500"
                        aria-label="Sumar"
                      >
                        +
                      </button>
                    </div>
                    <span className="w-20 shrink-0 text-right text-sm font-extrabold tabular-nums text-brand-navy sm:w-24">
                      {formatMoney(item.price * line.quantity)}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(line.itemId, 0)}
                      className="shrink-0 rounded p-1 text-slate-400 hover:text-red-600"
                      aria-label="Quitar"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <form action={formAction} className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-24">
        <input type="hidden" name="items" value={JSON.stringify(lines)} />
        <div>
          <Label htmlFor="locationId">Sede</Label>
          <Select
            id="locationId"
            name="locationId"
            value={locationId}
            onChange={(event) => setLocationId(event.target.value)}
            required
          >
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="customerName">Cliente</Label>
            <Input id="customerName" name="customerName" placeholder="Opcional" />
          </div>
          <div>
            <Label htmlFor="customerPhone">Teléfono</Label>
            <Input id="customerPhone" name="customerPhone" placeholder="Opcional" />
          </div>
        </div>
        <div>
          <Label htmlFor="paymentMethod">Medio de pago</Label>
          <Select id="paymentMethod" name="paymentMethod" defaultValue="CASH">
            <option value="CASH">Efectivo</option>
            <option value="TRANSFER">Transferencia</option>
            <option value="CARD">Tarjeta</option>
            <option value="OTHER">Otro</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="notes">Notas</Label>
          <Textarea id="notes" name="notes" rows={2} placeholder="Detalle, número de comprobante..." />
        </div>

        <div className="space-y-1 rounded-xl bg-brand-mist px-4 py-3 text-sm">
          <div className="flex justify-between text-slate-500">
            <span>Descuentos</span>
            <span>{displayedPricing ? `-${formatMoney(displayedPricing.discount)}` : "—"}</span>
          </div>
          <div className="flex justify-between text-lg font-extrabold text-brand-navy">
            <span>Total</span>
            <span>{displayedPricing ? formatMoney(displayedPricing.total) : "—"}</span>
          </div>
          {pricingStatus === "loading" ? (
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <Loader2 className="h-3 w-3 animate-spin" />
              Calculando totales…
            </p>
          ) : null}
          {pricingStatus === "error" ? (
            <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" />
                No pudimos calcular los totales.
              </span>
              <button
                type="button"
                onClick={() => {
                  setPricingError(null);
                  setPricingTick((current) => current + 1);
                }}
                className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
              >
                <RefreshCw className="h-3 w-3" />
                Reintentar
              </button>
            </div>
          ) : null}
        </div>

        {state.error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {state.error}
          </p>
        ) : null}
        {state.ok ? (
          <p className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {state.ok}
          </p>
        ) : null}

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={!canSubmit}
          title={
            pricingStatus === "error"
              ? "Reintentar el cálculo de totales para registrar la venta"
              : pricingStatus === "loading" && hasLines
                ? "Esperando el cálculo de totales"
                : undefined
          }
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Registrar venta
        </Button>
      </form>
    </div>
  );
}