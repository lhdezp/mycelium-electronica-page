import { db } from "@/lib/db";
import { requirePermission, can } from "@/lib/auth-helpers";
import { salesReport } from "@/lib/reports";
import { formatMoney } from "@/lib/money";
import { PageHeader, StatCard } from "@/components/admin/shared";
import { CatalogImportForm } from "@/app/admin/reportes/import-form";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";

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
  const fromDate = from ? new Date(`${from}T00:00:00`) : null;
  const toDate = to ? new Date(`${to}T23:59:59`) : null;

  const report = await salesReport({
    locationId: selected?.id ?? null,
    locationIds: user.role === "ADMIN" ? null : locations.map((entry) => entry.id),
    from: fromDate,
    to: toDate,
  });

  const exportQuery = new URLSearchParams();
  if (selected) exportQuery.set("location", selected.id);
  if (from) exportQuery.set("from", from);
  if (to) exportQuery.set("to", to);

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
            defaultValue={from ?? ""}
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
            defaultValue={to ?? ""}
            className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm sm:w-auto"
          />
        </div>
        <SubmitButton className="h-10 rounded-xl bg-brand-navy px-4 text-sm font-bold text-white hover:bg-brand-blue" pendingLabel="Aplicando…">
          Aplicar
        </SubmitButton>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Operaciones" value={String(report.count)} />
        <StatCard label="Facturado" value={formatMoney(report.total)} tone="green" />
        <StatCard label="Descuentos" value={formatMoney(report.discount)} tone="amber" />
        <StatCard
          label="Ticket promedio"
          value={formatMoney(report.count ? report.total / report.count : 0)}
          tone="navy"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white">
          <header className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-extrabold text-brand-navy">Por sede</h2>
          </header>
          <ul className="divide-y divide-slate-100">
            {report.locations.length === 0 ? (
              <li className="px-5 py-8 text-center text-sm text-slate-500">Sin ventas.</li>
            ) : (
              report.locations.map((entry) => (
                <li key={entry.name} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="break-words font-bold text-brand-navy">{entry.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {entry.count} operaciones · desc. {formatMoney(entry.discount)}
                    </p>
                  </div>
                  <span className="shrink-0 font-extrabold tabular-nums text-brand-navy">
                    {formatMoney(entry.total)}
                  </span>
                </li>
              ))
            )}
          </ul>
        </section>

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
      </div>

      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white">
        <header className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-extrabold text-brand-navy">Top 20 ítems vendidos</h2>
        </header>
        <div className="overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-bold">Ítem</th>
                <th className="px-4 py-3 font-bold">Tipo</th>
                <th className="px-4 py-3 font-bold">SKU</th>
                <th className="px-4 py-3 font-bold">Unidades</th>
                <th className="px-4 py-3 font-bold">Facturado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Sin ventas en el período.
                  </td>
                </tr>
              ) : (
                report.items.map((entry) => (
                  <tr key={`${entry.sku}-${entry.name}`}>
                    <td className="px-4 py-3 font-bold text-brand-navy">{entry.name}</td>
                    <td className="px-4 py-3">
                      <Badge tone={entry.kind === "SERVICE" ? "green" : "blue"}>
                        {entry.kind === "SERVICE" ? "Servicio" : "Producto"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{entry.sku}</td>
                    <td className="px-4 py-3 text-slate-600">{entry.quantity}</td>
                    <td className="px-4 py-3 font-extrabold text-brand-navy">
                      {formatMoney(entry.total)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {can(user, "CATALOG_WRITE") ? <CatalogImportForm /> : null}
    </div>
  );
}
