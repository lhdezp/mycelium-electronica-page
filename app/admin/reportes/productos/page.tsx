import { db } from "@/lib/db";
import { requirePermission, can } from "@/lib/auth-helpers";
import { productSalesReport } from "@/lib/reports";
import { formatMoney } from "@/lib/money";
import { PageHeader, StatCard } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { HorizontalBarChart } from "@/components/admin/charts";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function ProductReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    location?: string;
    from?: string;
    to?: string;
    kind?: string;
    category?: string;
  }>;
}) {
  const user = await requirePermission("REPORTS_READ");
  const { location: locationParam, from, to, kind, category } = await searchParams;

  const [locations, categories] = await Promise.all([
    user.role === "ADMIN"
      ? db.location.findMany({ where: { isActive: true }, orderBy: { name: "asc" } })
      : db.location.findMany({
          where: { isActive: true, userAccess: { some: { userId: user.id } } },
          orderBy: { name: "asc" },
        }),
    db.category.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const selected = locations.find((entry) => entry.id === locationParam) ?? null;
  const selectedCategory = categories.find((entry) => entry.id === category) ?? null;
  const selectedKind = kind as "PRODUCT" | "SERVICE" | null;

  const today = new Date();
  const defaultFrom = new Date(today.getFullYear(), today.getMonth(), 1);
  const fromDate = from ? new Date(`${from}T00:00:00`) : defaultFrom;
  const toDate = to ? new Date(`${to}T23:59:59`) : today;

  const report = await productSalesReport(
    {
      locationId: selected?.id ?? null,
      locationIds: user.role === "ADMIN" ? null : locations.map((entry) => entry.id),
      from: fromDate,
      to: toDate,
    },
    {
      kind: selectedKind ?? undefined,
      categoryId: selectedCategory?.id ?? undefined,
    },
  );

  const exportQuery = new URLSearchParams();
  if (selected) exportQuery.set("location", selected.id);
  if (from) exportQuery.set("from", from);
  if (to) exportQuery.set("to", to);
  if (selectedKind) exportQuery.set("kind", selectedKind);
  if (selectedCategory) exportQuery.set("category", selectedCategory.id);

  const dateFromStr = fromDate.toISOString().slice(0, 10);
  const dateToStr = toDate.toISOString().slice(0, 10);

  const topProductsData = report.items.slice(0, 20).map((item) => ({
    label: item.name,
    value: item.total,
    subtitle: `${item.quantity} unidades`,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Productos más vendidos"
        description="Ranking completo de productos y servicios por facturación."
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
              href={`/api/admin/reports/products?${exportQuery.toString()}`}
              className="inline-flex h-9 items-center rounded-lg bg-brand-blue px-3 text-xs font-bold text-white hover:bg-brand-blue-dark"
            >
              Exportar XLSX
            </a>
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
            Tipo
          </label>
          <select
            name="kind"
            defaultValue={selectedKind ?? ""}
            className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm sm:w-auto"
          >
            <option value="">Todos</option>
            <option value="PRODUCT">Productos</option>
            <option value="SERVICE">Servicios</option>
          </select>
        </div>
        <div className="min-w-0">
          <label className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
            Categoría
          </label>
          <select
            name="category"
            defaultValue={selectedCategory?.id ?? ""}
            className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm sm:w-auto"
          >
            <option value="">Todas</option>
            {categories.map((entry) => (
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Productos distintos" value={String(report.distinctProducts)} tone="blue" />
        <StatCard label="Unidades vendidas" value={String(report.totalUnits)} tone="green" />
        <StatCard label="Facturación total" value={formatMoney(report.totalRevenue)} tone="navy" />
        <StatCard
          label="Precio promedio"
          value={formatMoney(report.totalUnits > 0 ? report.totalRevenue / report.totalUnits : 0)}
          tone="amber"
        />
      </div>

      {/* Top 20 chart */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="mb-4 text-sm font-extrabold text-brand-navy">Top 20 por facturación</h2>
        <HorizontalBarChart data={topProductsData} maxValue={topProductsData[0]?.value ?? 1} />
      </section>

      {/* Full table */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white">
        <header className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-extrabold text-brand-navy">Ranking completo ({report.items.length} ítems)</h2>
        </header>
        <div className="overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[800px] text-sm">
            <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-bold">#</th>
                <th className="px-4 py-3 font-bold">Ítem</th>
                <th className="px-4 py-3 font-bold">Tipo</th>
                <th className="px-4 py-3 font-bold">SKU</th>
                <th className="px-4 py-3 font-bold">Categoría</th>
                <th className="px-4 py-3 font-bold text-right">Unidades</th>
                <th className="px-4 py-3 font-bold text-right">Facturado</th>
                <th className="px-4 py-3 font-bold text-right">Precio prom.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Sin ventas en el período con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                report.items.map((entry, index) => (
                  <tr key={`${entry.sku}-${entry.name}`} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 text-xs font-bold text-slate-400">{index + 1}</td>
                    <td className="px-4 py-3 font-bold text-brand-navy">{entry.name}</td>
                    <td className="px-4 py-3">
                      <Badge tone={entry.kind === "SERVICE" ? "green" : "blue"}>
                        {entry.kind === "SERVICE" ? "Servicio" : "Producto"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{entry.sku}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{entry.categoryName ?? "Sin categoría"}</td>
                    <td className="px-4 py-3 text-right text-slate-600 tabular-nums">{entry.quantity}</td>
                    <td className="px-4 py-3 text-right font-extrabold text-brand-navy tabular-nums">
                      {formatMoney(entry.total)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600 tabular-nums">
                      {formatMoney(entry.quantity > 0 ? entry.total / entry.quantity : 0)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
