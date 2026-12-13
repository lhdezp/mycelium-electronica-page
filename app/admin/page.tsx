import Link from "next/link";
import { AlertTriangle, ArrowRight, Bot, Package, ShoppingCart, TrendingUp } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser, can } from "@/lib/auth-helpers";
import { getSettings } from "@/lib/settings";
import { getGlobalInventoryOverview } from "@/lib/inventory";
import { startOfMonthInTimeZone } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { PageHeader, StatCard } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const user = await requireUser();
  const settings = await getSettings();
  const monthStart = startOfMonthInTimeZone(settings.timezone);
  const locationScope =
    user.role === "ADMIN"
      ? {}
      : { locationId: { in: user.locations.map((entry) => entry.id) } };

  const canSales = can(user, "SALES_READ");
  const canInventory = can(user, "INVENTORY_READ");
  const accessibleLocationIds =
    user.role === "ADMIN" ? null : user.locations.map((entry) => entry.id);

  const [itemCount, activeItems, salesMonth, salesRecent, inventoryOverview, pendingProposals] =
    await Promise.all([
      db.catalogItem.count(),
      db.catalogItem.count({ where: { isActive: true } }),
      canSales
        ? db.sale.aggregate({
            where: { status: "COMPLETED", createdAt: { gte: monthStart }, ...locationScope },
            _sum: { total: true },
            _count: true,
          })
        : Promise.resolve(null),
      canSales
        ? db.sale.findMany({
            where: { status: "COMPLETED", ...locationScope },
            orderBy: { createdAt: "desc" },
            take: 6,
            include: { location: true, user: true },
          })
        : Promise.resolve([]),
      canInventory
        ? getGlobalInventoryOverview(accessibleLocationIds)
        : Promise.resolve(null),
      can(user, "AI_USE")
        ? db.agentProposal.count({ where: { userId: user.id, status: "PENDING" } })
        : Promise.resolve(0),
    ]);

  const lowStock = (inventoryOverview?.rows ?? [])
    .filter((row) => row.total <= row.minTotal)
    .sort((a, b) => a.total - b.total)
    .slice(0, 8);
  const totalUnits = inventoryOverview?.totalUnits ?? 0;

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Hola, ${user.name.split(" ")[0]}`}
        description="Este es el estado del negocio hoy: catálogo, ventas del mes, stock crítico y propuestas pendientes del agente."
        actions={
          <>
            {can(user, "SALES_WRITE") ? (
              <Link
                href="/admin/ventas"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-blue px-4 text-sm font-bold text-white hover:bg-brand-blue-dark"
              >
                <ShoppingCart className="h-4 w-4" />
                Registrar venta
              </Link>
            ) : null}
            {can(user, "CATALOG_WRITE") ? (
              <Link
                href="/admin/catalogo"
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-brand-navy hover:border-brand-blue hover:text-brand-blue"
              >
                <Package className="h-4 w-4" />
                Gestionar catálogo
              </Link>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Ítems activos" value={String(activeItems)} hint={`${itemCount} en total`} />
        {canSales && salesMonth ? (
          <>
            <StatCard
              label="Ventas del mes"
              value={formatMoney(Number(salesMonth._sum.total ?? 0))}
              hint={`${salesMonth._count} operaciones`}
              tone="green"
            />
            <StatCard
              label="Ticket promedio"
              value={formatMoney(
                salesMonth._count ? Number(salesMonth._sum.total ?? 0) / salesMonth._count : 0,
              )}
              tone="navy"
            />
          </>
        ) : (
          <>
            <StatCard label="Ventas del mes" value="Sin acceso" hint="Pide permiso" tone="amber" />
            <StatCard label="Ticket promedio" value="Sin acceso" tone="amber" />
          </>
        )}
        <StatCard
          label="Propuestas del agente"
          value={String(pendingProposals)}
          hint={pendingProposals > 0 ? "Requieren revisión" : "Sin pendientes"}
          tone={pendingProposals > 0 ? "amber" : "blue"}
        />
        <StatCard
          label="Unidades totales"
          value={String(totalUnits)}
          hint="Stock general (productos, sedes con acceso)"
          tone="navy"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white">
          <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-brand-blue" />
              <h2 className="text-sm font-extrabold text-brand-navy">Últimas ventas</h2>
            </div>
            <Link href="/admin/ventas" className="text-xs font-bold text-brand-blue hover:underline">
              Ver todas
            </Link>
          </header>
          {salesRecent.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">
              {canSales ? "Todavía no hay ventas registradas." : "No tienes permiso para ver ventas."}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {salesRecent.map((sale) => (
                <li key={sale.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-brand-navy">
                      {sale.code} · {sale.location.name}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {sale.user.name} ·{" "}
                      {new Intl.DateTimeFormat("es-419", {
                        dateStyle: "short",
                        timeStyle: "short",
                      }).format(sale.createdAt)}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-extrabold tabular-nums text-brand-navy">
                    {formatMoney(sale.total)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white">
          <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <h2 className="text-sm font-extrabold text-brand-navy">Stock crítico</h2>
            </div>
            <Link
              href="/admin/inventario"
              className="text-xs font-bold text-brand-blue hover:underline"
            >
              Inventario
            </Link>
          </header>
          {lowStock.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">
              {canInventory ? "Sin alertas de stock." : "No tienes permiso para ver inventario."}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lowStock.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-brand-navy">{entry.name}</p>
                    <p className="text-[11px] text-slate-400">SKU {entry.sku}</p>
                  </div>
                  <Badge tone={entry.total === 0 ? "red" : "amber"} className="shrink-0">
                    {entry.total} / min {entry.minTotal}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {can(user, "AI_USE") ? (
        <section className="rounded-2xl border border-brand-blue/20 bg-white p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-blue/10 text-brand-blue">
                <Bot className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-extrabold text-brand-navy">Agente administrativo</p>
                <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
                  Pídele cambios de catálogo, descuentos, inventario o ajustes del negocio en
                  lenguaje natural. El agente propone y tú confirmas antes de aplicar.
                </p>
              </div>
            </div>
            <Link
              href="/admin/agente"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-navy px-4 text-sm font-bold text-white hover:bg-brand-blue"
            >
              Abrir agente
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
