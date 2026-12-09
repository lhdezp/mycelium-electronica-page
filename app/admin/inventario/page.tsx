import Link from "next/link";
import { AlertTriangle, Boxes, Globe, History, Lock } from "lucide-react";
import { db } from "@/lib/db";
import {
  requirePermission,
  can,
  canAny,
  canWriteLocation,
} from "@/lib/auth-helpers";
import { getGlobalInventoryOverview } from "@/lib/inventory";
import { PageHeader, EmptyState } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { adjustInventoryAction, repairInventoryAction } from "@/app/admin/inventario/actions";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ location?: string; view?: string }>;
}) {
  const user = await requirePermission("INVENTORY_READ");
  const { location: locationParam, view } = await searchParams;

  const locations =
    user.role === "ADMIN"
      ? await db.location.findMany({ where: { isActive: true }, orderBy: { name: "asc" } })
      : await db.location.findMany({
          where: { isActive: true, userAccess: { some: { userId: user.id } } },
          orderBy: { name: "asc" },
        });

  if (locations.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Inventario" />
        <EmptyState
          title="No tienes sedes asignadas"
          description="Pídele a un administrador que te asigne al menos una sede para operar inventario y ventas."
        />
      </div>
    );
  }

  // Default to general view.
  const showGeneral = view === "general" || (!locationParam && view !== "location");

  const selected = locations.find((entry) => entry.id === locationParam) ?? locations[0];

  const canAdjust = can(user, "INVENTORY_WRITE");
  const writableLocationIds = new Set(
    user.role === "ADMIN"
      ? locations.map((entry) => entry.id)
      : user.locations
          .filter((entry) => entry.canWrite)
          .map((entry) => entry.id),
  );
  const canWrite = canAdjust && canWriteLocation(user, selected.id);
  const canRepair = canAdjust && writableLocationIds.size > 0;
  const canWorkOffline = canAny(user, ["INVENTORY_WRITE", "SALES_WRITE"]);
  const isReadOnlyLocation = (locationId: string) =>
    !(user.role === "ADMIN" || writableLocationIds.has(locationId));

  if (showGeneral && view !== "location" && !locationParam) {
    const overview = await getGlobalInventoryOverview(
      user.role === "ADMIN" ? null : locations.map((entry) => entry.id),
    );
    return (
      <div className="space-y-6">
        <PageHeader
          title="Inventario"
          description="El inventario general es la suma de las sedes a las que tienes acceso. Los ajustes se hacen por sede."
          actions={
            <div className="flex flex-wrap gap-2">
              <Link
                href="/admin/inventario?view=general"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-brand-blue bg-brand-blue px-3 text-xs font-bold text-white"
              >
                <Globe className="h-3.5 w-3.5" />
                General
              </Link>
              {locations.map((entry) => (
                <Link
                  key={entry.id}
                  href={`/admin/inventario?location=${entry.id}`}
                  title={isReadOnlyLocation(entry.id) ? "Solo lectura" : undefined}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:border-brand-blue hover:text-brand-blue"
                >
                  {isReadOnlyLocation(entry.id) ? (
                    <Lock className="h-3 w-3" aria-hidden="true" />
                  ) : null}
                  {entry.name}
                </Link>
              ))}
              {canRepair ? (
                <ActionForm action={repairInventoryAction} successMessage="Inventario reparado.">
                  <SubmitButton size="sm" variant="outline" pendingLabel="Reparando…">
                    Reparar inventario
                  </SubmitButton>
                </ActionForm>
              ) : null}
              {canWorkOffline ? (
                <a
                  href="/admin/offline"
                  className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:border-brand-blue hover:text-brand-blue"
                >
                  Modo offline
                </a>
              ) : null}
            </div>
          }
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Productos</p>
            <p className="mt-2 text-2xl font-extrabold text-brand-navy">{overview.rows.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Unidades totales</p>
            <p className="mt-2 text-2xl font-extrabold text-brand-navy">{overview.totalUnits}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Con alerta</p>
            <p className="mt-2 text-2xl font-extrabold text-amber-600">{overview.lowCount}</p>
          </div>
        </div>

        <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
            <div className="flex min-w-0 items-center gap-2">
              <Globe className="h-4 w-4 shrink-0 text-brand-blue" />
              <h2 className="break-words text-sm font-extrabold text-brand-navy">Inventario general (sedes con acceso)</h2>
            </div>
            <Badge tone="blue" className="shrink-0">Solo lectura</Badge>
          </div>
          {overview.rows.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">No hay productos activos para inventariar.</div>
          ) : (
            <div className="overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[860px] text-sm">
                <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-bold">Producto</th>
                    <th className="px-4 py-3 font-bold">Stock general</th>
                    <th className="px-4 py-3 font-bold">Desglose por sede</th>
                    <th className="px-4 py-3 font-bold">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overview.rows.map((row) => {
                    const low = row.lowLocations > 0 || row.total <= row.minTotal;
                    return (
                      <tr key={row.id} className="align-top hover:bg-slate-50/60">
                        <td className="px-4 py-3">
                          <p className="font-bold text-brand-navy">{row.name}</p>
                          <p className="text-[11px] text-slate-400">{row.sku}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold", low ? "bg-amber-100 text-amber-800" : "bg-emerald-50 text-emerald-700")}>
                            {low ? <AlertTriangle className="h-3 w-3" /> : null}
                            {row.total}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-2">
                            {row.byLocation.map((loc) => (
                              <Link
                                key={loc.locationId}
                                href={`/admin/inventario?location=${loc.locationId}`}
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                                  loc.quantity <= loc.minQuantity
                                    ? "border-amber-200 bg-amber-50 text-amber-800"
                                    : "border-slate-200 bg-slate-50 text-slate-600",
                                )}
                                title={`Mínimo: ${loc.minQuantity}`}
                              >
                                {loc.locationName}: {loc.quantity}
                              </Link>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {row.lowLocations > 0 ? `${row.lowLocations} sede(s) bajo mínimo` : "OK"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  const [products, movements] = await Promise.all([
    db.catalogItem.findMany({
      where: { kind: "PRODUCT", isActive: true },
      include: { inventory: { where: { locationId: selected.id } } },
      orderBy: { name: "asc" },
    }),
    db.stockMovement.findMany({
      where: { locationId: selected.id },
      include: { item: true, user: true },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
  ]);

  const totalUnits = products.reduce((sum, item) => sum + (item.inventory[0]?.quantity ?? 0), 0);
  const lowCount = products.filter((item) => {
    const entry = item.inventory[0];
    return entry && entry.quantity <= entry.minQuantity;
  }).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventario"
        description="Stock por sede. Cada ajuste queda registrado con usuario, motivo y fecha."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/inventario?view=general"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:border-brand-blue hover:text-brand-blue"
            >
              <Globe className="h-3.5 w-3.5" />
              General
            </Link>
            {locations.map((entry) => (
              <Link
                key={entry.id}
                href={`/admin/inventario?location=${entry.id}`}
                title={isReadOnlyLocation(entry.id) ? "Solo lectura" : undefined}
                className={cn(
                  "inline-flex h-9 max-w-full items-center gap-1 break-words rounded-lg border px-3 text-left text-xs font-bold",
                  entry.id === selected.id
                    ? "border-brand-blue bg-brand-blue text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-brand-blue hover:text-brand-blue",
                )}
              >
                {isReadOnlyLocation(entry.id) ? (
                  <Lock className="h-3 w-3" aria-hidden="true" />
                ) : null}
                {entry.name}
              </Link>
            ))}
            {canRepair ? (
              <ActionForm action={repairInventoryAction} successMessage="Inventario reparado.">
                <SubmitButton size="sm" variant="outline" pendingLabel="Reparando…">
                  Reparar inventario
                </SubmitButton>
              </ActionForm>
            ) : null}
            {canWorkOffline ? (
              <a
                href="/admin/offline"
                className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:border-brand-blue hover:text-brand-blue"
              >
                Modo offline
              </a>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Productos</p>
          <p className="mt-2 text-2xl font-extrabold text-brand-navy">{products.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Unidades en sede</p>
          <p className="mt-2 text-2xl font-extrabold text-brand-navy">{totalUnits}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Bajo mínimo</p>
          <p className="mt-2 text-2xl font-extrabold text-amber-600">{lowCount}</p>
        </div>
      </div>

      <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2">
            <Boxes className="h-4 w-4 shrink-0 text-brand-blue" />
            <h2 className="break-words text-sm font-extrabold text-brand-navy">{selected.name}</h2>
          </div>
          {!canWrite ? <Badge tone="amber" className="shrink-0">Solo lectura</Badge> : <Badge tone="green" className="shrink-0">Puede ajustar</Badge>}
        </div>

        {products.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500">No hay productos activos para inventariar.</div>
        ) : (
          <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-bold">Producto</th>
                  <th className="px-4 py-3 font-bold">Stock</th>
                  <th className="px-4 py-3 font-bold">Mínimo</th>
                  <th className="px-4 py-3 font-bold">Ajuste</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((item) => {
                  const entry = item.inventory[0];
                  const quantity = entry?.quantity ?? 0;
                  const minQuantity = entry?.minQuantity ?? 0;
                  const low = quantity <= minQuantity;
                  return (
                    <tr key={item.id} className="align-top hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-bold text-brand-navy">{item.name}</p>
                        <p className="text-[11px] text-slate-400">{item.sku}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold", low ? "bg-amber-100 text-amber-800" : "bg-emerald-50 text-emerald-700")}>
                          {low ? <AlertTriangle className="h-3 w-3" /> : null}
                          {quantity}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{minQuantity}</td>
                      <td className="px-4 py-3">
                        {canWrite ? (
                          <ActionForm action={adjustInventoryAction} successMessage="Inventario actualizado." className="flex flex-wrap items-center gap-2">
                            <input type="hidden" name="locationId" value={selected.id} />
                            <input type="hidden" name="itemId" value={item.id} />
                            <select name="mode" className="h-9 rounded-lg border border-slate-200 px-2 text-xs" defaultValue="set" aria-label="Modo">
                              <option value="set">Fijar</option>
                              <option value="delta">Sumar/restar</option>
                            </select>
                            <Input name="quantity" type="number" defaultValue={quantity} className="h-9 w-24" aria-label="Cantidad" />
                            <Input name="reason" placeholder="Motivo" className="h-9 w-36" aria-label="Motivo" />
                            <SubmitButton size="sm" pendingLabel="Aplicando…">Aplicar</SubmitButton>
                          </ActionForm>
                        ) : (
                          <span className="text-xs text-slate-400">Sin permiso de escritura</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4">
          <History className="h-4 w-4 text-brand-blue" />
          <h2 className="text-sm font-extrabold text-brand-navy">Últimos movimientos</h2>
        </div>
        {movements.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-500">Todavía no hay movimientos en esta sede.</div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {movements.map((movement) => (
              <li key={movement.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-brand-navy">
                    {movement.item.name}{" "}
                    <span className={movement.quantity >= 0 ? "text-emerald-600" : "text-red-600"}>
                      ({movement.quantity >= 0 ? "+" : ""}{movement.quantity})
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {movement.type} · {movement.user.name} ·{" "}
                    {new Intl.DateTimeFormat("es-419", { dateStyle: "short", timeStyle: "short" }).format(movement.createdAt)}
                    {movement.reason ? ` · ${movement.reason}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
