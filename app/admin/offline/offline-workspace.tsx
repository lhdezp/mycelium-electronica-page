"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  CloudOff,
  Cloud,
  Loader2,
  RefreshCw,
  ShoppingCart,
  WifiOff,
} from "lucide-react";
import {
  offlineDb,
  type CachedInventory,
  type PendingOperation,
} from "@/lib/offline/db";
import { cacheBootstrap, enqueueOperation, resolveConflict, syncPending } from "@/lib/offline/sync";
import { formatMoney } from "@/lib/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

type Location = { id: string; name: string; canWrite: boolean };
type Item = { id: string; name: string; sku: string; kind: "PRODUCT" | "SERVICE"; priceCents: number };

type SaleLine = { itemId: string; quantity: number };

export function OfflineWorkspace() {
  const [online, setOnline] = useState(true);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [locationId, setLocationId] = useState("");
  const [mode, setMode] = useState<"STOCK" | "SALE">("STOCK");
  const [itemId, setItemId] = useState("");
  const [quantity, setQuantity] = useState(0);
  const [reason, setReason] = useState("");
  const [lines, setLines] = useState<SaleLine[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("CASH");

  const locations = useLiveQuery(() => offlineDb().locations.toArray(), [], [] as Location[]);
  const items = useLiveQuery(() => offlineDb().catalog.toArray(), [], [] as Item[]);
  const inventory = useLiveQuery(() => offlineDb().inventory.toArray(), [], [] as CachedInventory[]);
  const operations = useLiveQuery(
    () => offlineDb().operations.orderBy("createdAt").reverse().toArray(),
    [],
    [] as PendingOperation[],
  );

  const inventoryMap = useMemo(
    () => new Map(inventory.map((entry) => [`${entry.locationId}:${entry.itemId}`, entry])),
    [inventory],
  );
  const itemMap = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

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
        setLoading(false);
      }
      if (navigator.onLine) await refresh();
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const first = items[0];
    // Keep a valid item selected when the cached catalog loads or changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItemId((current) => current || first?.id || "");
  }, [items]);

  async function doSync() {
    setError(null);
    setMessage(null);
    try {
      const result = await syncPending(setMessage);
      if (result.conflicts > 0) {
        setMessage(
          `Sincronizado con ${result.conflicts} conflicto(s). Revisalos abajo antes de reintentar.`,
        );
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "La sincronización falló.");
    }
  }

  async function addStock() {
    if (!locationId || !itemId) return;
    const current = inventoryMap.get(`${locationId}:${itemId}`);
    await enqueueOperation("STOCK_ADJUSTMENT", {
      locationId,
      itemId,
      quantity,
      reason: reason || "Ajuste offline",
      baseVersion: current?.version,
    });
    await offlineDb().inventory.put({
      key: `${locationId}:${itemId}`,
      locationId,
      itemId,
      quantity,
      version: current?.version ?? 0,
      updatedAt: Date.now(),
    });
    setReason("");
    setMessage("Ajuste guardado. Se sincroniza al reconectar.");
    if (online) void doSync();
  }

  async function addSale() {
    if (!locationId || lines.length === 0) return;
    await enqueueOperation("SALE", {
      locationId,
      customerName: customerName || undefined,
      paymentMethod,
      items: lines.map((line) => ({
        itemId: line.itemId,
        quantity: line.quantity,
        unitPriceCents: itemMap.get(line.itemId)?.priceCents ?? 0,
        discountCents: 0,
      })),
    });
    setLines([]);
    setCustomerName("");
    setMessage("Venta guardada localmente. Se sincroniza al reconectar.");
    if (online) void doSync();
  }

  const total = lines.reduce(
    (sum, line) => sum + (itemMap.get(line.itemId)?.priceCents ?? 0) * line.quantity,
    0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <Badge tone={online ? "green" : "amber"}>
          {online ? <Cloud className="mr-1 inline h-3 w-3" /> : <WifiOff className="mr-1 inline h-3 w-3" />}
          {online ? "En línea" : "Sin conexión"}
        </Badge>
        <span className="text-xs text-slate-500">
          {operations.filter((op) => op.status === "pending").length} operación(es) pendientes ·{" "}
          {operations.filter((op) => op.status === "conflict").length} conflictos
        </span>
        <div className="ml-auto flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={refresh} disabled={loading || !online}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Actualizar datos
          </Button>
          <Button type="button" size="sm" onClick={doSync} disabled={!online}>
            Sincronizar
          </Button>
        </div>
      </div>

      {!online ? (
        <p className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <CloudOff className="h-4 w-4" />
          Estás trabajando sin conexión. Los cambios se guardan en este dispositivo.
        </p>
      ) : null}
      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-xl border border-brand-blue/20 bg-brand-mist px-3 py-2 text-xs font-semibold text-brand-navy">
          {message}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={mode === "STOCK" ? "navy" : "outline"}
          onClick={() => setMode("STOCK")}
        >
          Ajuste de stock
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "SALE" ? "navy" : "outline"}
          onClick={() => setMode("SALE")}
        >
          Venta
        </Button>
      </div>

      {locations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">
          No hay sedes disponibles en caché. Conectate y actualizá los datos.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-start">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <div>
              <Label>Sede</Label>
              <Select value={locationId} onChange={(event) => setLocationId(event.target.value)}>
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </Select>
            </div>

            {mode === "STOCK" ? (
              <>
                <div>
                  <Label>Ítem</Label>
                  <Select value={itemId} onChange={(event) => setItemId(event.target.value)}>
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Nueva cantidad</Label>
                  <Input
                    type="number"
                    min={0}
                    value={quantity}
                    onChange={(event) => setQuantity(Number(event.target.value))}
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Stock actual en caché:{" "}
                    {inventoryMap.get(`${locationId}:${itemId}`)?.quantity ?? 0}
                  </p>
                </div>
                <div>
                  <Label>Motivo</Label>
                  <Input
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Conteo, merma, recepción..."
                  />
                </div>
                <Button type="button" onClick={addStock} className="w-full">
                  Guardar ajuste
                </Button>
              </>
            ) : (
              <>
                <div>
                  <Label>Agregar ítem</Label>
                  <div className="grid max-h-48 gap-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          setLines((current) => {
                            const existing = current.find((line) => line.itemId === item.id);
                            return existing
                              ? current.map((line) =>
                                  line.itemId === item.id
                                    ? { ...line, quantity: line.quantity + 1 }
                                    : line,
                                )
                              : [...current, { itemId: item.id, quantity: 1 }];
                          })
                        }
                        className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-slate-50"
                      >
                        <span className="truncate">{item.name}</span>
                        <span className="shrink-0 font-bold text-brand-blue">
                          {formatMoney(item.priceCents)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {lines.length > 0 ? (
                  <ul className="space-y-1 rounded-xl bg-slate-50 p-3 text-xs">
                    {lines.map((line) => (
                      <li key={line.itemId} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {line.quantity}x {itemMap.get(line.itemId)?.name}
                        </span>
                        <button
                          type="button"
                          className="text-red-600"
                          onClick={() =>
                            setLines((current) => current.filter((entry) => entry.itemId !== line.itemId))
                          }
                        >
                          quitar
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div>
                  <Label>Cliente</Label>
                  <Input value={customerName} onChange={(event) => setCustomerName(event.target.value)} />
                </div>
                <div>
                  <Label>Pago</Label>
                  <Select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                    <option value="CASH">Efectivo</option>
                    <option value="TRANSFER">Transferencia</option>
                    <option value="CARD">Tarjeta</option>
                    <option value="OTHER">Otro</option>
                  </Select>
                </div>
                <div className="flex items-center justify-between text-sm font-extrabold text-brand-navy">
                  <span>Total estimado</span>
                  <span>{formatMoney(total)}</span>
                </div>
                <Button type="button" onClick={addSale} disabled={lines.length === 0} className="w-full">
                  <ShoppingCart className="h-4 w-4" />
                  Guardar venta
                </Button>
              </>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white">
            <header className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-extrabold text-brand-navy">Cola de sincronización</h2>
            </header>
            {operations.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">Sin operaciones.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {operations.map((operation) => (
                  <li key={operation.operationId} className="px-5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-brand-navy">
                        {operation.type === "SALE" ? "Venta" : "Ajuste de stock"} ·{" "}
                        {new Intl.DateTimeFormat("es-AR", {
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
                    {operation.status === "conflict" ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={async () => {
                            const state = operation.serverState as { currentVersion?: number } | null;
                            await resolveConflict(
                              operation.operationId,
                              "retry_with_server_version",
                              state?.currentVersion,
                            );
                            await doSync();
                          }}
                          disabled={!online}
                        >
                          Reintentar sobre versión del servidor
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => resolveConflict(operation.operationId, "discard")}
                        >
                          Descartar mi cambio
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
