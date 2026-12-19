import { db } from "@/lib/db";
import { requirePermission, can } from "@/lib/auth-helpers";
import {
  salesReport,
  productSalesReport,
  salesComparisonReport,
  dailySalesReport,
  paymentMethodReport,
} from "@/lib/reports";
import { formatMoney } from "@/lib/money";
import { PageHeader, StatCard } from "@/components/admin/shared";
import { CatalogImportForm } from "@/app/admin/reportes/import-form";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  BarChart,
  ComparisonBarChart,
  HorizontalBarChart,
  DonutChart,
  TrendChart,
  GrowthIndicator,
} from "@/components/admin/charts";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ location?: string; from?: string; to?: string }>;
}) {
  const user = await requirePermission("REPORTS_READ");
  const { location: locationParam, from, to } = await searchParams;

  const locations =
    user.role === "ADMIN"
      ? await db.location.findMany({ where: { isActive: true }, orderBy: { name: "asc" } })
      : await db.location.findMany({
          where: { isActive: true, userAccess: { some: { userId: user.id } } },
          orderBy: { name: "asc" },
        });

  const selected = locations.find((entry) => entry.id === locationParam) ?? null;

  // Default to current month if no dates provided
  const today = new Date();
  const defaultFrom = new Date(today.getFullYear(), today.getMonth(), 1);
  const fromDate = from ? new Date(`${from}T00:00:00`) : defaultFrom;
  const toDate = to ? new Date(`${to}T23:59:59`) : today;

  // Calculate previous period for comparison
  const periodLength = toDate.getTime() - fromDate.getTime();
  const prevFromDate = new Date(fromDate.getTime() - periodLength);
  const prevToDate = new Date(fromDate.getTime() - 1);

  const [
    report,
    comparison,
    dailySales,
    paymentMethods,
    productSales,
  ] = await Promise.all([
    salesReport({
      locationId: selected?.id ?? null,
      locationIds: user.role === "ADMIN" ? null : locations.map((entry) => entry.id),
      from: fromDate,
      to: toDate,
    }),
    salesComparisonReport(
      {
        locationId: selected?.id ?? null,
        locationIds: user.role === "ADMIN" ? null : locations.map((entry) => entry.id),
        from: fromDate,
        to: toDate,
      },
      {
        locationId: selected?.id ?? null,
        locationIds: user.role === "ADMIN" ? null : locations.map((entry) => entry.id),
        from: prevFromDate,
        to: prevToDate,
      },
    ),
    dailySalesReport({
      locationId: selected?.id ?? null,
      locationIds: user.role === "ADMIN" ? null : locations.map((entry) => entry.id),
      from: fromDate,
      to: toDate,
    }),
    paymentMethodReport({
      locationId: selected?.id ?? null,
      locationIds: user.role === "ADMIN" ? null : locations.map((entry) => entry.id),
      from: fromDate,
      to: toDate,
    }),
    productSalesReport({
      locationId: selected?.id ?? null,
      locationIds: user.role === "ADMIN" ? null : locations.map((entry) => entry.id),
      from: fromDate,
      to: toDate,
    }),
  ]);

  const exportQuery = new URLSearchParams();
  if (selected) exportQuery.set("location", selected.id);
  if (from) exportQuery.set("from", from);
  if (to) exportQuery.set("to", to);

  const dateFromStr = fromDate.toISOString().slice(0, 10);
  const dateToStr = toDate.toISOString().slice(0, 10);

  // Prepare chart data
  const locationChartData = report.locations.slice(0, 6).map((loc) => ({
    label: loc.name.length > 10 ? loc.name.slice(0, 9) + "…" : loc.name,
    value: loc.total,
  }));

  const dailyChartData = dailySales.daily.slice(-14).map((d) => ({
    label: d.date.slice(5), // MM-DD format
    value: d.total,
  }));

  const comparisonData = report.locations.slice(0, 5).map((loc) => {
    const prev = comparison.previous.locations.find((p) => p.name === loc.name);
    return {
      label: loc.name.length > 8 ? loc.name.slice(0, 7) + "…" : loc.name,
      current: loc.total,
      previous: prev?.total ?? 0,
    };
  });

  const topProductsData = productSales.items.slice(0, 10).map((item) => ({
    label: item.name,
    value: item.total,
    subtitle: `${item.quantity} uds.`,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reportes"
        description="Ventas generales y por sede, con exportación a XLSX e importación masiva de catálogo."
        actions={
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/admin/reports/sales?${exportQuery.toString()}`}
              className="inline-flex h-9 items-center rounded-lg bg-brand-blue px-3 text-xs font-bold text-white hover:bg-brand-blue-dark"
            >
              Exportar ventas
            </a>
            {can(user, "CATALOG_READ") ? (
              <a
                href="/api/admin/reports/catalog"
                className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-brand-navy hover:border-brand-blue hover:text-brand-blue"
              >
                Exportar catálogo
              </a>
            ) : null}
          </div>
        }
      />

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
          Aplicar
        </SubmitButton>
      </form>

      {/* Comparison metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Operaciones"
          value={String(report.count)}
          hint={comparison.countGrowth !== 0 ? `${comparison.countGrowth >= 0 ? "+" : ""}${comparison.countGrowth.toFixed(1)}% vs período anterior` : undefined}
          tone={comparison.countGrowth >= 0 ? "green" : "amber"}
        />
        <StatCard
          label="Facturado"
          value={formatMoney(report.total)}
          hint={comparison.revenueGrowth !== 0 ? `${comparison.revenueGrowth >= 0 ? "+" : ""}${comparison.revenueGrowth.toFixed(1)}% vs período anterior` : undefined}
          tone={comparison.revenueGrowth >= 0 ? "green" : "amber"}
        />
        <StatCard
          label="Descuentos"
          value={formatMoney(report.discount)}
          tone="amber"
        />
        <StatCard
          label="Ticket promedio"
          value={formatMoney(report.count ? report.total / report.count : 0)}
          hint={comparison.avgTicketGrowth !== 0 ? `${comparison.avgTicketGrowth >= 0 ? "+" : ""}${comparison.avgTicketGrowth.toFixed(1)}% vs período anterior` : undefined}
          tone="navy"
        />
      </div>

      {/* Charts row 1: Daily trend and comparison */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-extrabold text-brand-navy">
            Evolución diaria ({dailySales.totalDays} días)
          </h2>
          <TrendChart data={dailyChartData} height={140} />
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-extrabold text-brand-navy">
            Comparativa por sede (actual vs período anterior)
          </h2>
          <ComparisonBarChart data={comparisonData} height={140} />
        </section>
      </div>

      {/* Charts row 2: Location distribution and payment methods */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-extrabold text-brand-navy">Ventas por sede</h2>
          <BarChart data={locationChartData} height={160} color="blue" />
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-extrabold text-brand-navy">Medios de pago</h2>
          <DonutChart
            data={paymentMethods.methods.map((m) => ({
              label: m.method === "CASH" ? "Efectivo" : m.method === "TRANSFER" ? "Transferencia" : m.method === "CARD" ? "Tarjeta" : m.method,
              value: m.total,
            }))}
            size={140}
          />
        </section>
      </div>

      {/* Top products ranking */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-extrabold text-brand-navy">Top 10 productos por facturación</h2>
          <Link
            href={`/admin/reportes/productos${selected ? `?location=${selected.id}` : ""}${from ? `${selected ? "&" : "?"}from=${from}` : ""}${to ? `&to=${to}` : ""}`}
            className="inline-flex items-center gap-1 text-xs font-bold text-brand-blue hover:underline"
          >
            Ver ranking completo
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        <div className="p-5">
          <HorizontalBarChart data={topProductsData} maxValue={topProductsData[0]?.value ?? 1} />
        </div>
      </section>

      {/* Users table */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white">
        <header className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-extrabold text-brand-navy">Por usuario</h2>
        </header>
        <ul className="divide-y divide-slate-100">
          {report.users.length === 0 ? (
            <li className="px-5 py-8 text-center text-sm text-slate-500">Sin ventas.</li>
          ) : (
            report.users.map((entry) => (
              <li key={entry.name} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <div className="min-w-0">
                  <p className="break-words font-bold text-brand-navy">{entry.name}</p>
                  <p className="text-[11px] text-slate-400">{entry.count} ventas</p>
                </div>
                <span className="shrink-0 font-extrabold tabular-nums text-brand-navy">
                  {formatMoney(entry.total)}
                </span>
              </li>
            ))
          )}
        </ul>
      </section>

      {can(user, "CATALOG_WRITE") ? <CatalogImportForm /> : null}
    </div>
  );
}
