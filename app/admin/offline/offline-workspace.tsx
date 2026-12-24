"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Cloud,
  CloudOff,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  WifiOff,
  Wrench,
} from "lucide-react";
import {
  offlineDb,
  type CachedCatalogItem,
  type CachedDiscount,
  type CachedInventory,
  type CachedLocation,
  type CachedPrice,
  type CachedServiceOrder,
  type PendingOperation,
} from "@/lib/offline/db";
import {
  adjustCachedQuantity,
  cacheBootstrap,
  cancelOperation,
  enqueueOperation,
  resolveConflict,
  syncPending,
} from "@/lib/offline/sync";
import { priceOfflineSale } from "@/lib/offline/pricing";
import { formatMoney } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

type SaleLine = { itemId: string; quantity: number; intake: boolean };

const operationLabels: Record<PendingOperation["type"], string> = {
  SALE: "Venta",
  STOCK_ADJUSTMENT: "Ajuste de stock",
  VOID_SALE: "Anulación de venta",
  FINISH_SERVICE_ORDER: "Finalizar servicio",
};

export function OfflineWorkspace({
  canSell,
  canAdjust,
}: {
  canSell: boolean;
  canAdjust: boolean;
}) {
  const [online, setOnline] = useState(true);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [locationId, setLocationId] = useState("");
  const [tab, setTab] = useState<"SALE" | "STOCK" | "SERVICE_ORDERS">(
    canSell ? "SALE" : "STOCK",
  );

  // Per-operation pending flags: prevent double-enqueuing while an operation
  // is being saved locally (and, when online, synced right after).
  const [savingSale, setSavingSale] = useState(false);
  const [savingStock, setSavingStock] = useState<Record<string, boolean>>({});
  const [syncing, setSyncing] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [finishingServiceId, setFinishingServiceId] = useState<string | null>(null);

  const [saleQuery, setSaleQuery] = useState("");
  const [lines, setLines] = useState<SaleLine[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [notes, setNotes] = useState("");

  const [stockQuery, setStockQuery] = useState("");
  const [stockReason, setStockReason] = useState("");
  const [drafts, setDrafts] = useState<Record<string, number>>({});

  const locations = useLiveQuery(
    () => offlineDb().locations.toArray(),
    [],
    [] as CachedLocation[],
  );
  const items = useLiveQuery(() => offlineDb().catalog.toArray(), [], [] as CachedCatalogItem[]);
  const inventory = useLiveQuery(
    () => offlineDb().inventory.toArray(),
    [],
    [] as CachedInventory[],
  );
  const prices = useLiveQuery(() => offlineDb().prices.toArray(), [], [] as CachedPrice[]);
  const discounts = useLiveQuery(
    () => offlineDb().discounts.toArray(),
    [],
    [] as CachedDiscount[],
  );
  const operations = useLiveQuery(
    () => offlineDb().operations.orderBy("createdAt").reverse().toArray(),
    [],
    [] as PendingOperation[],
  );
  const cachedServiceOrders = useLiveQuery(
    () => offlineDb().serviceOrders.orderBy("createdAt").toArray(),
    [],
    [] as CachedServiceOrder[],
  );

  const finishingIds = useMemo(() => {
    const ids = new Set<string>();
    for (const operation of operations) {
      if (operation.type !== "FINISH_SERVICE_ORDER") continue;
      // Hide the cached order while the finish is queued, conflicting, or
      // synced but not yet refreshed from the server.
      if (operation.status === "failed") continue;
      const id = operation.payload.serviceOrderId;
      if (typeof id === "string") ids.add(id);
    }
    return ids;
  }, [operations]);

  const visibleServiceOrders = useMemo(
    () =>
      cachedServiceOrders.filter(
        (order) => order.locationId === locationId && !finishingIds.has(order.id),
      ),
    [cachedServiceOrders, finishingIds, locationId],
  );

  const inventoryMap = useMemo(
    () => new Map(inventory.map((entry) => [`${entry.locationId}:${entry.itemId}`, entry])),
    [inventory],
  );
  const priceMap = useMemo(
    () => new Map(prices.map((entry) => [`${entry.locationId}:${entry.itemId}`, entry])),
    [prices],
  );
  const itemMap = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  const pricing = useMemo(
    () => priceOfflineSale(lines, locationId, itemMap, inventoryMap, priceMap, discounts),
    [lines, locationId, itemMap, inventoryMap, priceMap, discounts],
  );

  const pendingCount = operations.filter((op) => op.status === "pending").length;
  const conflictCount = operations.filter((op) => op.status === "conflict").length;

  const selectedLocation = locations.find((entry) => entry.id === locationId) ?? null;

  const saleCatalog = useMemo(() => {
    const normalized = saleQuery.trim().toLowerCase();
    if (!normalized) return items;
    return items.filter((item) =>
      `${item.name} ${item.sku}`.toLowerCase().includes(normalized),
    );
  }, [items, saleQuery]);

  const stockCatalog = useMemo(() => {
    const normalized = stockQuery.trim().toLowerCase();
    return items
      .filter((item) => item.kind === "PRODUCT")
      .filter((item) => !normalized || `${item.name} ${item.sku}`.toLowerCase().includes(normalized));
  }, [items, stockQuery]);

  function stockFor(itemId: string) {
    return inventoryMap.get(`${locationId}:${itemId}`)?.quantity ?? 0;
  }

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    if (locationId) return;
    if (locations.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLocationId(locations[0].id);
    }
  }, [locations, locationId]);

  // Changing the branch invalidates the current cart: prices and stock differ.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLines([]);
  }, [locationId]);

  useEffect(() => {
    const next: Record<string, number> = {};
    for (const item of items) {
      if (item.kind !== "PRODUCT") continue;
      next[item.id] = inventoryMap.get(`${locationId}:${item.id}`)?.quantity ?? 0;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDrafts(next);
  }, [locationId, items, inventoryMap]);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const data = await cacheBootstrap();
      setLocationId((current) => current || data.locations[0]?.id || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No pudimos actualizar los datos.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cached = await offlineDb().locations.toArray();
      if (!cancelled && cached.length > 0) {
        setLocationId((current) => current || cached[0].id);
      }
      // Stop the spinner even when there is no cache and we are offline.
      if (!cancelled) setLoading(false);
      if (navigator.onLine) await refresh();
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function doSync() {
    if (syncing) return;
    setSyncing(true);
    setError(null);
    setMessage(null);
    try {
      const result = await syncPending(setMessage);
      if (result.conflicts > 0) {
        setMessage(
          `Sincronizado con ${result.conflicts} conflicto(s). Revísalos abajo antes de reintentar.`,
        );
      }
      if (navigator.onLine) await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "La sincronización falló.");
    } finally {
      setSyncing(false);
    }
  }

  function addToCart(item: CachedCatalogItem) {
    if (!locationId) return;
    const stock = item.kind === "SERVICE" ? Number.POSITIVE_INFINITY : stockFor(item.id);
    const current = lines.find((line) => line.itemId === item.id)?.quantity ?? 0;
    if (current + 1 > stock) {
      setError(`${item.name}: solo hay ${Math.max(0, stock)} disponible(s) en esta sede.`);
      return;
    }
    setError(null);
    setLines((currentLines) => {
      const existing = currentLines.find((line) => line.itemId === item.id);
      if (existing) {
        return currentLines.map((line) =>
          line.itemId === item.id ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [...currentLines, { itemId: item.id, quantity: 1, intake: false }];
    });
  }

  function toggleIntake(itemId: string, intake: boolean) {
    setLines((current) =>
      current.map((line) => (line.itemId === itemId ? { ...line, intake } : line)),
    );
  }

  function setLineQuantity(itemId: string, quantity: number) {
    const item = itemMap.get(itemId);
    if (!item) return;
    if (quantity <= 0) {
      setLines((current) => current.filter((line) => line.itemId !== itemId));
      return;
    }
    if (item.kind === "PRODUCT" && quantity > stockFor(itemId)) {
      setError(`${item.name}: solo hay ${stockFor(itemId)} disponible(s) en esta sede.`);
      return;
    }
    setError(null);
    setLines((current) =>
      current.map((line) => (line.itemId === itemId ? { ...line, quantity } : line)),
    );
  }

  async function queueSale() {
    if (!canSell || !locationId || pricing.lines.length === 0 || savingSale) return;
    setSavingSale(true);
    try {
      const payloadItems = pricing.lines.map((line) => {
        const item = itemMap.get(line.itemId);
        const selected = lines.find((entry) => entry.itemId === line.itemId);
        return {
          itemId: line.itemId,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discount: line.discount,
          intake: item?.kind === "SERVICE" && selected?.intake === true ? true : undefined,
        };
      });

      await enqueueOperation("SALE", {
        locationId,
        customerName: customerName || undefined,
        customerPhone: customerPhone || undefined,
        paymentMethod,
        notes: notes || undefined,
        items: payloadItems,
      });

      // Optimistic stock: keep the cached branch stock honest for the next sale.
      for (const line of pricing.lines) {
        if (itemMap.get(line.itemId)?.kind === "PRODUCT") {
          await adjustCachedQuantity(locationId, line.itemId, -line.quantity);
        }
      }

      setLines([]);
      setCustomerName("");
      setCustomerPhone("");
      setNotes("");
      setMessage("Venta guardada localmente. Se sincroniza al reconectar.");
      if (online) await doSync();
    } finally {
      setSavingSale(false);
    }
  }

  async function queueStock(itemId: string) {
    if (!canAdjust || !locationId || savingStock[itemId]) return;
    setSavingStock((current) => ({ ...current, [itemId]: true }));
    try {
      const quantity = Math.max(0, Math.trunc(Number(drafts[itemId] ?? 0) || 0));
      const current = inventoryMap.get(`${locationId}:${itemId}`);
      await enqueueOperation("STOCK_ADJUSTMENT", {
        locationId,
        itemId,
        quantity,
        reason: stockReason || "Ajuste offline",
        baseVersion: current?.version,
      });
      await adjustCachedQuantity(locationId, itemId, quantity - (current?.quantity ?? 0));
      setMessage("Ajuste guardado localmente. Se sincroniza al reconectar.");
      if (online) await doSync();
    } finally {
      setSavingStock((current) => ({ ...current, [itemId]: false }));
    }
  }

  async function restoreSaleStock(operation: PendingOperation) {
    const payload = operation.payload as {
      locationId?: string;
      items?: { itemId: string; quantity: number }[];
    };
    if (!payload.locationId || !Array.isArray(payload.items)) return;
    for (const line of payload.items) {
      if (itemMap.get(line.itemId)?.kind === "PRODUCT") {
        await adjustCachedQuantity(payload.locationId, line.itemId, line.quantity);
      }
    }
  }

  async function queueVoid(operation: PendingOperation) {
    if (!canSell || voidingId) return;
    const saleId = operation.serverResult?.saleId;
    if (typeof saleId !== "string" || !saleId) return;
    if (!window.confirm("¿Anular esta venta? Se devolverá el stock al inventario.")) return;
    setVoidingId(operation.operationId);
    try {
      await enqueueOperation("VOID_SALE", { saleId });
      await restoreSaleStock(operation);
      setMessage("Anulación guardada localmente. Se sincroniza al reconectar.");
      if (online) await doSync();
    } finally {
      setVoidingId(null);
    }
  }

  async function finishCachedServiceOrder(order: CachedServiceOrder) {
    if (!canSell || finishingServiceId) return;
    setFinishingServiceId(order.id);
    try {
      await enqueueOperation("FINISH_SERVICE_ORDER", { serviceOrderId: order.id });
      setMessage(
        online
          ? "Servicio finalizado. Sincronizando…"
          : "Finalización guardada localmente. Se sincroniza al reconectar.",
      );
      if (online) await doSync();
    } finally {
      setFinishingServiceId(null);
    }
  }

  async function cancel(operation: PendingOperation) {
    if (!window.confirm("¿Eliminar esta operación pendiente del dispositivo?")) return;
    await cancelOperation(operation.operationId);
    if (operation.type === "SALE" && operation.status !== "synced") {
      await restoreSaleStock(operation);
    }
    setMessage("Operación eliminada del dispositivo.");
  }

  async function clearSynced() {
    if (!window.confirm("¿Limpiar el historial de operaciones sincronizadas?")) return;
    await offlineDb().operations.where("status").equals("synced").delete();
    setMessage("Historial sincronizado eliminado del dispositivo.");
  }

  if (locations.length === 0 && !loading) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">
          No hay sedes con permiso de escritura en caché. Conéctate a internet,
          verifica que tengas acceso de escritura a al menos una sede y haz clic en{" "}
          <strong>Actualizar datos</strong>.
        </div>
        <Button type="button" onClick={refresh} disabled={loading || !online}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Actualizar datos
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <Badge tone={online ? "green" : "amber"}>
          {online ? (
            <Cloud className="mr-1 inline h-3 w-3" />
          ) : (
            <WifiOff className="mr-1 inline h-3 w-3" />
          )}
          {online ? "En línea" : "Sin conexión"}
        </Badge>
        <span className="text-xs text-slate-500">
          {pendingCount} operación(es) pendientes · {conflictCount} conflictos
        </span>
        <div className="ml-auto flex w-full justify-end gap-2 sm:w-auto">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={refresh}
            disabled={loading || !online}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Actualizar datos
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={doSync}
            disabled={!online || syncing}
          >
            {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cloud className="h-4 w-4" />}
            {syncing ? "Sincronizando…" : "Sincronizar"}
          </Button>
        </div>
      </div>

      {!online ? (
        <p className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <CloudOff className="h-4 w-4" />
          Estás trabajando sin conexión. Ventas y ajustes se guardan en este dispositivo.
        </p>
      ) : null}
      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="flex items-start gap-2 rounded-xl border border-brand-blue/20 bg-brand-mist px-3 py-2 text-xs font-semibold text-brand-navy">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {message}
        </p>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <Label>Sede de trabajo</Label>
          <Select value={locationId} onChange={(event) => setLocationId(event.target.value)}>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </Select>
        </div>
        {canSell || canAdjust ? (
          <div className="flex flex-wrap gap-2">
            {canSell ? (
              <Button
                type="button"
                size="sm"
                variant={tab === "SALE" ? "navy" : "outline"}
                onClick={() => setTab("SALE")}
              >
                <ShoppingCart className="h-4 w-4" />
                Venta
              </Button>
            ) : null}
            {canAdjust ? (
              <Button
                type="button"
                size="sm"
                variant={tab === "STOCK" ? "navy" : "outline"}
                onClick={() => setTab("STOCK")}
              >
                <Boxes className="h-4 w-4" />
                Inventario
              </Button>
            ) : null}
            {canSell ? (
              <Button
                type="button"
                size="sm"
                variant={tab === "SERVICE_ORDERS" ? "navy" : "outline"}
                onClick={() => setTab("SERVICE_ORDERS")}
              >
                <Wrench className="h-4 w-4" />
                Servicios en taller ({visibleServiceOrders.length})
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {tab === "SALE" && canSell ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_1fr] lg:items-start">
          <div className="min-w-0 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={saleQuery}
                  onChange={(event) => setSaleQuery(event.target.value)}
                  placeholder="Buscar por nombre o SKU"
                  className="h-11 w-full rounded-xl border border-slate-200 pl-10 pr-3 text-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15"
                />
              </div>
              <div className="mt-3 grid max-h-80 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                {saleCatalog.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addToCart(item)}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-left text-xs hover:border-brand-blue hover:bg-brand-blue/5"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-bold text-brand-navy">{item.name}</span>
                      <span className="text-[10px] text-slate-400">
                        {item.kind === "SERVICE" ? "Servicio" : `Stock ${stockFor(item.id)}`} ·{" "}
                        {item.sku}
                      </span>
                    </span>
                    <span className="shrink-0 font-bold text-brand-blue">
                      {formatMoney(item.price)}
                    </span>
                  </button>
                ))}
                {saleCatalog.length === 0 ? (
                  <p className="col-span-full py-6 text-center text-xs text-slate-500">
                    No encontramos ítems en el catálogo offline.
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
                    const priced = pricing.lines.find((entry) => entry.itemId === line.itemId);
                    if (!item) return null;
                    return (
                      <li key={line.itemId} className="flex min-w-0 items-center gap-2 px-4 py-3 sm:gap-3 sm:px-5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-brand-navy">{item.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {formatMoney(priced?.unitPrice ?? item.price)} c/u
                            {item.kind === "PRODUCT" && line.quantity > stockFor(item.id)
                              ? ` · stock ${stockFor(item.id)}`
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
                                onChange={(event) =>
                                  toggleIntake(line.itemId, event.target.checked)
                                }
                                className="h-3.5 w-3.5 rounded border-slate-300 text-brand-blue"
                              />
                              Servicio de ingreso
                            </label>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center rounded-lg border border-slate-200">
                          <button
                            type="button"
                            onClick={() => setLineQuantity(line.itemId, line.quantity - 1)}
                            className="px-2 py-1 text-slate-500"
                            aria-label="Restar"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-8 text-center text-xs font-bold">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => setLineQuantity(line.itemId, line.quantity + 1)}
                            className="px-2 py-1 text-slate-500"
                            aria-label="Sumar"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="w-20 shrink-0 text-right text-sm font-extrabold tabular-nums text-brand-navy sm:w-24">
                          {formatMoney(priced?.lineTotal ?? item.price * line.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setLineQuantity(line.itemId, 0)}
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

          <div className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Cliente</Label>
                <Input
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Opcional"
                />
              </div>
              <div>
                <Label>Teléfono</Label>
                <Input
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                  placeholder="Opcional"
                />
              </div>
            </div>
            <div>
              <Label>Medio de pago</Label>
              <Select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                <option value="CASH">Efectivo</option>
                <option value="TRANSFER">Transferencia</option>
                <option value="CARD">Tarjeta</option>
                <option value="OTHER">Otro</option>
              </Select>
            </div>
            <div>
              <Label>Notas</Label>
              <Input
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Detalle, comprobante..."
              />
            </div>

            {pricing.warnings.length > 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                {pricing.warnings.map((warning) => (
                  <p key={warning} className="flex items-start gap-1">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    {warning}
                  </p>
                ))}
              </div>
            ) : null}

            <div className="space-y-1 rounded-xl bg-brand-mist px-4 py-3 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span>{formatMoney(pricing.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Descuentos</span>
                <span>{pricing.discount > 0 ? `-${formatMoney(pricing.discount)}` : "—"}</span>
              </div>
              <div className="flex justify-between text-lg font-extrabold text-brand-navy">
                <span>Total</span>
                <span>{formatMoney(pricing.total)}</span>
              </div>
            </div>

            <Button
              type="button"
              size="lg"
              className="w-full"
              onClick={queueSale}
              disabled={!locationId || lines.length === 0 || savingSale}
            >
              {savingSale ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShoppingCart className="h-4 w-4" />
              )}
              {savingSale ? "Guardando…" : "Guardar venta"}
            </Button>
            <p className="text-[11px] text-slate-400">
              El total es una estimación con los datos en caché. El servidor recalcula precios y
              descuentos al sincronizar.
            </p>
          </div>
        </div>
      ) : null}

      {tab === "STOCK" && canAdjust ? (
        <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-center gap-2">
              <Boxes className="h-4 w-4 text-brand-blue" />
              <h2 className="text-sm font-extrabold text-brand-navy">
                Inventario · {selectedLocation?.name ?? "Sede"}
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={stockQuery}
                  onChange={(event) => setStockQuery(event.target.value)}
                  placeholder="Buscar producto"
                  className="h-9 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs outline-none focus:border-brand-blue sm:w-52"
                />
              </div>
              <Input
                value={stockReason}
                onChange={(event) => setStockReason(event.target.value)}
                placeholder="Motivo (conteo, merma...)"
                className="h-9 w-full text-xs sm:w-52"
              />
            </div>
          </div>

          {stockCatalog.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              No hay productos para inventariar en caché.
            </p>
          ) : (
            <div className="overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-bold">Producto</th>
                    <th className="px-4 py-3 font-bold">Stock en caché</th>
                    <th className="px-4 py-3 font-bold">Mínimo</th>
                    <th className="px-4 py-3 font-bold">Nueva cantidad</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stockCatalog.map((item) => {
                    const entry = inventoryMap.get(`${locationId}:${item.id}`);
                    const current = entry?.quantity ?? 0;
                    const min = entry?.minQuantity ?? 0;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3">
                          <p className="font-bold text-brand-navy">{item.name}</p>
                          <p className="text-[11px] text-slate-400">{item.sku}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={
                              current <= min
                                ? "rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800"
                                : "rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700"
                            }
                          >
                            {current}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">{min}</td>
                        <td className="px-4 py-3">
                          <Input
                            type="number"
                            min={0}
                            value={drafts[item.id] ?? current}
                            onChange={(event) =>
                              setDrafts((currentDrafts) => ({
                                ...currentDrafts,
                                [item.id]: Number(event.target.value),
                              }))
                            }
                            className="h-9 w-24 text-xs"
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => queueStock(item.id)}
                            disabled={savingStock[item.id]}
                          >
                            {savingStock[item.id] ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : null}
                            {savingStock[item.id] ? "Guardando…" : "Guardar"}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {tab === "SERVICE_ORDERS" && canSell ? (
        <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-brand-navy">
              <Wrench className="h-4 w-4 text-brand-blue" />
              Servicios en taller · {selectedLocation?.name ?? "Sede"}
            </h2>
            <p className="mt-1 text-[11px] text-slate-400">
              Prestaciones con ingreso de equipo pendientes en esta sede. Al finalizar, la
              operación se sincroniza con el servidor.
            </p>
          </div>
          {visibleServiceOrders.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              No hay servicios pendientes en esta sede.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {visibleServiceOrders.map((order) => (
                <li
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-brand-navy">
                      {order.itemName}
                      {order.quantity > 1 ? ` · ${order.quantity}x` : ""}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {order.customerName ?? "Sin cliente"}
                      {order.customerPhone ? ` · ${order.customerPhone}` : ""}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {order.saleCode} ·{" "}
                      {new Intl.DateTimeFormat("es-419", {
                        dateStyle: "short",
                        timeStyle: "short",
                      }).format(order.createdAt)}{" "}
                      · {order.createdByName}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => finishCachedServiceOrder(order)}
                    disabled={finishingServiceId !== null}
                  >
                    {finishingServiceId === order.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : null}
                    {finishingServiceId === order.id ? "Finalizando…" : "Marcar finalizado"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-extrabold text-brand-navy">Cola de sincronización</h2>
          {operations.some((operation) => operation.status === "synced") ? (
            <Button type="button" size="sm" variant="ghost" onClick={clearSynced}>
              Limpiar sincronizadas
            </Button>
          ) : null}
        </div>
        {operations.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">Sin operaciones.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {operations.map((operation) => {
              const saleId = operation.serverResult?.saleId;
              return (
                <li key={operation.operationId} className="px-5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-brand-navy">
                      {operationLabels[operation.type]} ·{" "}
                      {new Intl.DateTimeFormat("es-419", {
                        dateStyle: "short",
                        timeStyle: "short",
                      }).format(operation.createdAt)}
                    </p>
                    <Badge
                      tone={
                        operation.status === "synced"
                          ? "green"
                          : operation.status === "conflict"
                            ? "amber"
                            : operation.status === "failed"
                              ? "red"
                              : "blue"
                      }
                    >
                      {operation.status}
                    </Badge>
                  </div>
                  {operation.error ? (
                    <p className="mt-1 flex items-start gap-1 text-[11px] text-amber-700">
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                      {operation.error}
                    </p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {operation.status === "conflict" ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          onClick={async () => {
                            if (resolvingId) return;
                            setResolvingId(operation.operationId);
                            try {
                              const state = operation.serverState as {
                                currentVersion?: number;
                              } | null;
                              await resolveConflict(
                                operation.operationId,
                                "retry_with_server_version",
                                state?.currentVersion,
                              );
                              await doSync();
                            } finally {
                              setResolvingId(null);
                            }
                          }}
                          disabled={!online || resolvingId !== null || syncing}
                        >
                          {resolvingId === operation.operationId ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : null}
                          {resolvingId === operation.operationId
                            ? "Reintentando…"
                            : "Reintentar sobre versión del servidor"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => resolveConflict(operation.operationId, "discard")}
                          disabled={resolvingId !== null || syncing}
                        >
                          Descartar mi cambio
                        </Button>
                      </>
                    ) : null}
                    {operation.status !== "synced" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-red-600 hover:bg-red-50"
                        onClick={() => cancel(operation)}
                        disabled={resolvingId !== null || syncing}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Eliminar
                      </Button>
                    ) : null}
                    {operation.type === "SALE" &&
                    operation.status === "synced" &&
                    typeof saleId === "string" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-red-600 hover:bg-red-50"
                        onClick={() => queueVoid(operation)}
                        disabled={voidingId !== null || syncing}
                      >
                        {voidingId === operation.operationId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        {voidingId === operation.operationId ? "Anulando…" : "Anular venta"}
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
