import { db } from "@/lib/db";
import { requirePermission, can, canReadLocation } from "@/lib/auth-helpers";
import { inventoryReport, stockMovementReport } from "@/lib/reports";
import { PageHeader, StatCard } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { BarChart, HorizontalBarChart, DonutChart } from "@/components/admin/charts";
import { AlertTriangle, ArrowLeft, Download } from "lucide-react";
import Link from "next/link";
import { formatMoney } from "@/lib/money";
import type { StockMovementType } from "@prisma/client";

export const dynamic = "force-dynamic";

const movementTypeLabels: Record<StockMovementType, string> = {
  PURCHASE: "Compra",
  SALE: "Venta",
  ADJUSTMENT: "Ajuste",
  TRANSFER: "Transferencia",
  RETURN: "Devolución",
};

export default async function InventoryReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    location?: string;
    from?: string;
    to?: string;
    type?: StockMovementType;
    view?: string;
  }>;
}) {
  const user = await requirePermission("INVENTORY_READ");
  const { location: locationParam, from, to, type, view } = await searchParams;

  const locations =
    user.role === "ADMIN"
      ? await db.location.findMany({ where: { isActive: true }, orderBy: { name: "asc" } })
      : await db.location.findMany({
          where: { isActive: true, userAccess: { some: { userId: user.id } } },
          orderBy: { name: "asc" },
        });

  const selected = locations.find((entry) => entry.id === locationParam) ?? null;

  // Default view is inventory overview
  const showMovements = view === "movements";

  const today = new Date();
  const defaultFrom = new Date(today.getFullYear(), today.getMonth(), 1);
  const fromDate = from ? new Date(`${from}T00:00:00`) : defaultFrom;
  const toDate = to ? new Date(`${to}T23:59:59`) : today;

  const [inventoryData, movementData] = await Promise.all([
    inventoryReport(
      user.role === "ADMIN"
        ? selected ? [selected.id] : null
        : selected && canReadLocation(user, selected.id)
          ? [selected.id]
          : locations.map((l) => l.id),
    ),
    stockMovementReport(
      {
        locationId: selected?.id ?? null,
        locationIds: user.role === "ADMIN" ? null : locations.map((l) => l.id),
        from: showMovements ? fromDate : undefined,
        to: showMovements ? toDate : undefined,
      },
      { type: type ?? undefined },
    ),
  ]);

  const exportQuery = new URLSearchParams();
  if (selected) exportQuery.set("location", selected.id);
  if (from) exportQuery.set("from", from);
  if (to) exportQuery.set("to", to);
  if (type) exportQuery.set("type", type);

  const dateFromStr = fromDate.toISOString().slice(0, 10);
  const dateToStr = toDate.toISOString().slice(0, 10);

  // Chart data
  const stockByLocation = inventoryData.locations.map((loc) => {
    const locTotal = inventoryData.rows.reduce(
      (sum, row) => sum + (row.byLocation.find((l) => l.locationId === loc.id)?.quantity ?? 0),
      0,
    );
    return { label: loc.name.length > 10 ? loc.name.slice(0, 9) + "…" : loc.name, value: locTotal };
  });

  const lowStockProducts = inventoryData.rows
    .filter((row) => row.isLow)
    .slice(0, 10)
    .map((row) => ({
      label: row.name,
      value: row.totalQuantity,
      subtitle: `Mínimo: ${row.totalMin}`,
    }));

  const movementTypeData = movementData.byType.map((t) => ({
    label: movementTypeLabels[t.type as StockMovementType] ?? t.type,
    value: t.count,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reportes de inventario"
        description="Stock actual y movimientos por sede, con exportación a XLSX."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/reportes"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-brand-navy hover:border-brand-blue hover:text-brand-blue"
            >
              <ArrowLeft className="h-3 w-3" />
              Volver a reportes
            </Link>
            <a
              href={`/api/admin/reports/inventory?${selected ? `location=${selected.id}` : ""}`}
              className="inline-flex h-9 items-center rounded-lg bg-brand-blue px-3 text-xs font-bold text-white hover:bg-brand-blue-dark"
            >
              <Download className="mr-1.5 h-3 w-3" />
              Exportar inventario
            </a>
            <a
              href={`/api/admin/reports/movements?${exportQuery.toString()}`}
              className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-brand-navy hover:border-brand-blue hover:text-brand-blue"
            >
              <Download className="mr-1.5 h-3 w-3" />
              Exportar movimientos
            </a>
          </div>
        }
      />

      {/* View tabs */}
      <div className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-2">
        <Link
          href={`/admin/reportes/inventario${selected ? `?location=${selected.id}` : ""}`}
          className={`inline-flex h-9 items-center rounded-xl px-4 text-xs font-bold transition-colors ${
            !showMovements
              ? "bg-brand-navy text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Stock actual
        </Link>
        <Link
          href={`/admin/reportes/inventario?view=movements${selected ? `&location=${selected.id}` : ""}`}
          className={`inline-flex h-9 items-center rounded-xl px-4 text-xs font-bold transition-colors ${
            showMovements
              ? "bg-brand-navy text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Movimientos
        </Link>
      </div>

      {/* Filters for movements view */}
      {showMovements && (
        <form className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="min-w-0">
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
              Sede
            </label>
            <select
              name="location"
              defaultValue={selected?.id ?? ""}
              className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm sm:w-auto"
            >
              <option value="">Todas</option>
              {locations.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
              Tipo
            </label>
            <select
              name="type"
              defaultValue={type ?? ""}
              className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm sm:w-auto"
            >
              <option value="">Todos</option>
              <option value="PURCHASE">Compra</option>
              <option value="SALE">Venta</option>
              <option value="ADJUSTMENT">Ajuste</option>
              <option value="TRANSFER">Transferencia</option>
              <option value="RETURN">Devolución</option>
            </select>
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
              Desde
            </label>
            <input
              type="date"
              name="from"
              defaultValue={dateFromStr}
              className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm sm:w-auto"
            />
          </div>
          <div className="min-w-0">
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
              Hasta
            </label>
            <input
              type="date"
              name="to"
              defaultValue={dateToStr}
              className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm sm:w-auto"
            />
          </div>
          <SubmitButton className="h-10 rounded-xl bg-brand-navy px-4 text-sm font-bold text-white hover:bg-brand-blue" pendingLabel="Aplicando…">
            Filtrar
          </SubmitButton>
        </form>
      )}

      {!showMovements ? (
        <>
          {/* Inventory overview stats */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Productos activos" value={String(inventoryData.totalProducts)} tone="blue" />
            <StatCard label="Unidades totales" value={String(inventoryData.totalUnits)} tone="green" />
            <StatCard
              label="Bajo mínimo"
              value={String(inventoryData.lowStockCount)}
              tone="amber"
            />
            <StatCard
              label="% en alerta"
              value={inventoryData.totalProducts > 0
                ? `${((inventoryData.lowStockCount / inventoryData.totalProducts) * 100).toFixed(1)}%`
                : "0%"}
              tone="navy"
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 text-sm font-extrabold text-brand-navy">Stock por sede</h2>
              {stockByLocation.length > 0 ? (
                <BarChart data={stockByLocation} height={160} color="green" />
              ) : (
                <div className="flex h-32 items-center justify-center text-sm text-slate-400">
                  Sin datos
                </div>
              )}
            </section>

            <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 text-sm font-extrabold text-brand-navy">
                Movimientos por tipo (últimos 500)
              </h2>
              {movementTypeData.length > 0 ? (
                <DonutChart data={movementTypeData} size={140} />
              ) : (
                <div className="flex h-32 items-center justify-center text-sm text-slate-400">
                  Sin movimientos
                </div>
              )}
            </section>
          </div>

          {/* Low stock alert list */}
          {inventoryData.lowStockCount > 0 && (
            <section className="min-w-0 rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="mb-4 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                <h2 className="text-sm font-extrabold text-amber-800">
                  Productos con stock bajo mínimo
                </h2>
              </div>
              <HorizontalBarChart data={lowStockProducts} showRank={false} />
            </section>
          )}

          {/* Inventory table */}
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white">
            <header className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-extrabold text-brand-navy">
                Inventario detallado ({inventoryData.rows.length} productos)
              </h2>
            </header>
            <div className="overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[600px] text-sm">
                <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-bold">Producto</th>
                    <th className="px-4 py-3 font-bold">SKU</th>
                    <th className="px-4 py-3 font-bold">Categoría</th>
                    <th className="px-4 py-3 font-bold text-right">Stock total</th>
                    <th className="px-4 py-3 font-bold text-right">Mínimo</th>
                    <th className="px-4 py-3 font-bold">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inventoryData.rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        No hay productos.
                      </td>
                    </tr>
                  ) : (
                    inventoryData.rows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 font-bold text-brand-navy">{row.name}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">{row.sku}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">{row.categoryName ?? "Sin categoría"}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{row.totalQuantity}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-500">{row.totalMin}</td>
                        <td className="px-4 py-3">
                          <Badge tone={row.isLow ? "amber" : "green"}>
                            {row.isLow ? "Bajo" : "OK"}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <>
          {/* Movements view */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Movimientos" value={String(movementData.total)} tone="blue" />
            <StatCard
              label="Tipos distintos"
              value={String(movementData.byType.length)}
              tone="green"
            />
            <StatCard
              label="Mayor tipo"
              value={movementData.byType[0]
                ? movementTypeLabels[movementData.byType[0].type as StockMovementType]
                : "-"}
              tone="navy"
            />
            <StatCard
              label="Unidades movidas"
              value={String(
                movementData.byType.reduce((sum, t) => sum + t.quantity, 0)
              )}
              tone="amber"
            />
          </div>

          {/* Movement type chart */}
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 text-sm font-extrabold text-brand-navy">Movimientos por tipo</h2>
            {movementTypeData.length > 0 ? (
              <BarChart data={movementTypeData} height={140} color="navy" />
            ) : (
              <div className="flex h-32 items-center justify-center text-sm text-slate-400">
                Sin movimientos en el período
              </div>
            )}
          </section>

          {/* Movement list */}
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white">
            <header className="border-b border-slate-100 px-5 py-4">
              <h2 className="text-sm font-extrabold text-brand-navy">
                Últimos movimientos
              </h2>
            </header>
            <div className="overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[800px] text-sm">
                <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-bold">Fecha</th>
                    <th className="px-4 py-3 font-bold">Tipo</th>
                    <th className="px-4 py-3 font-bold">Sede</th>
                    <th className="px-4 py-3 font-bold">Producto</th>
                    <th className="px-4 py-3 font-bold text-right">Cantidad</th>
                    <th className="px-4 py-3 font-bold">Usuario</th>
                    <th className="px-4 py-3 font-bold">Motivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movementData.movements.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        Sin movimientos con los filtros seleccionados.
                      </td>
                    </tr>
                  ) : (
                    movementData.movements.map((mov) => (
                      <tr key={mov.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {new Intl.DateTimeFormat("es-419", {
                            dateStyle: "short",
                            timeStyle: "short",
                          }).format(mov.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            tone={
                              mov.type === "SALE" || mov.type === "TRANSFER"
                                ? "blue"
                                : mov.type === "PURCHASE" || mov.type === "RETURN"
                                  ? "green"
                                  : "amber"
                            }
                          >
                            {movementTypeLabels[mov.type]}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{mov.location.name}</td>
                        <td className="px-4 py-3 font-bold text-brand-navy">{mov.item.name}</td>
                        <td className="px-4 py-3 text-right">
                          <span
                            className={
                              mov.quantity >= 0 ? "text-emerald-600" : "text-red-600"
                            }
                          >
                            {mov.quantity >= 0 ? "+" : ""}
                            {mov.quantity}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">{mov.user.name}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {mov.reason ?? "-"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
