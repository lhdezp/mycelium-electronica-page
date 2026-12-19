import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission, can, canAny } from "@/lib/auth-helpers";
import { PageHeader, EmptyState } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";
import { SaleForm } from "@/app/admin/ventas/sale-form";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { voidSaleAction } from "@/app/admin/ventas/actions";
import { InvoiceDownloadButton } from "@/components/admin/invoice-download-button";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const paymentLabels: Record<string, string> = {
  CASH: "Efectivo",
  TRANSFER: "Transferencia",
  CARD: "Tarjeta",
  OTHER: "Otro",
};

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<{ location?: string; from?: string; to?: string }>;
}) {
  const user = await requirePermission("SALES_READ");
  const { location: locationParam, from, to } = await searchParams;
  const canWrite = can(user, "SALES_WRITE");
  const canWorkOffline = canAny(user, ["INVENTORY_WRITE", "SALES_WRITE"]);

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

  const sales = await db.sale.findMany({
    where: {
      ...(selected
        ? { locationId: selected.id }
        : user.role === "ADMIN"
          ? {}
          : { locationId: { in: locations.map((entry) => entry.id) } }),
      ...(fromDate || toDate
        ? {
            createdAt: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          }
        : {}),
    },
    include: { location: true, user: true, items: true },
    orderBy: { createdAt: "desc" },
    take: 60,
  });

  const completed = sales.filter((sale) => sale.status === "COMPLETED");
  const total = completed.reduce((sum, sale) => sum + Number(sale.total), 0);

  const writableLocations = locations.filter(
    (entry) =>
      user.role === "ADMIN" ||
      user.locations.some((access) => access.id === entry.id && access.canWrite),
  );

  const saleItems =
    canWrite && writableLocations.length > 0
      ? await db.catalogItem.findMany({
          where: { isActive: true },
          orderBy: { name: "asc" },
          include: {
            inventory: { where: { locationId: writableLocations[0].id } },
          },
        })
      : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ventas"
        description="Cada venta registra usuario responsable, sede, medio de pago y snapshot de precios al momento de la operación."
        actions={
          <div className="flex flex-wrap gap-2">
            {canWorkOffline ? (
              <a
                href="/admin/offline"
                className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-brand-navy hover:border-brand-blue hover:text-brand-blue"
              >
                Modo offline
              </a>
            ) : null}
            <a
              href={`/api/admin/reports/sales?format=xlsx${
                selected ? `&location=${selected.id}` : ""
              }${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}`}
              className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-brand-navy hover:border-brand-blue hover:text-brand-blue"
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
            {locations.map((entry) => {
              const writable = writableLocations.some(
                (location) => location.id === entry.id,
              );
              return (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                  {writable ? "" : " (solo lectura)"}
                </option>
              );
            })}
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
        <SubmitButton className="h-10 rounded-xl bg-brand-navy px-4 text-sm font-bold text-white hover:bg-brand-blue" pendingLabel="Filtrando…">
          Filtrar
        </SubmitButton>
      </form>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
            Operaciones
          </p>
          <p className="mt-2 text-2xl font-extrabold text-brand-navy">{completed.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
            Facturado
          </p>
          <p className="mt-2 text-2xl font-extrabold text-brand-navy">{formatMoney(total)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
            Ticket promedio
          </p>
          <p className="mt-2 text-2xl font-extrabold text-brand-navy">
            {formatMoney(completed.length ? total / completed.length : 0)}
          </p>
        </div>
      </div>

      {canWrite ? (
        writableLocations.length === 0 ? (
          <EmptyState
            title={
              locations.length > 0
                ? "Sin permiso de escritura en ninguna sede"
                : "No tienes sedes asignadas"
            }
            description={
              locations.length > 0
                ? "Tienes acceso de lectura a una o más sedes, pero necesitas permiso de escritura para registrar ventas."
                : "Necesitas al menos una sede asignada con permiso de escritura para registrar ventas."
            }
            action={
              user.role === "ADMIN" ? (
                <Link
                  href="/admin/sedes"
                  className="inline-flex h-9 items-center rounded-lg border border-brand-blue bg-brand-blue px-3 text-xs font-bold text-white"
                >
                  Gestionar sedes
                </Link>
              ) : undefined
            }
          />
        ) : (
          <section>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-[0.16em] text-slate-500">
              Nueva venta
            </h2>
            <SaleForm
              locations={writableLocations.map((entry) => ({ id: entry.id, name: entry.name }))}
              items={saleItems.map((item) => ({
                id: item.id,
                name: item.name,
                sku: item.sku,
                kind: item.kind,
                price: Number(item.price),
                stock: item.inventory[0]?.quantity ?? 0,
              }))}
            />
          </section>
        )
      ) : null}

      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-extrabold text-brand-navy">Historial</h2>
        </div>
        {sales.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500">
            No hay ventas con esos filtros.
          </div>
        ) : (
          <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-bold">Código</th>
                  <th className="px-4 py-3 font-bold">Fecha</th>
                  <th className="px-4 py-3 font-bold">Sede</th>
                  <th className="px-4 py-3 font-bold">Usuario</th>
                  <th className="px-4 py-3 font-bold">Ítems</th>
                  <th className="px-4 py-3 font-bold">Pago</th>
                  <th className="px-4 py-3 font-bold">Total</th>
                  <th className="px-4 py-3 font-bold">Estado</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.map((sale) => (
                  <tr key={sale.id} className={sale.status === "VOID" ? "opacity-60" : ""}>
                    <td className="px-4 py-3 font-bold text-brand-navy">{sale.code}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {new Intl.DateTimeFormat("es-419", {
                        dateStyle: "short",
                        timeStyle: "short",
                      }).format(sale.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{sale.location.name}</td>
                    <td className="px-4 py-3 text-slate-600">{sale.user.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {sale.items.map((item) => `${item.quantity}x ${item.name}`).join(", ")}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {paymentLabels[sale.paymentMethod] ?? sale.paymentMethod}
                    </td>
                    <td className="px-4 py-3 font-extrabold text-brand-navy">
                      {formatMoney(sale.total)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={sale.status === "VOID" ? "red" : "green"}>
                        {sale.status === "VOID" ? "Anulada" : "Completada"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <InvoiceDownloadButton saleId={sale.id} saleName={sale.code} size="sm" />
                        {sale.status === "COMPLETED" &&
                        canWrite &&
                        (user.role === "ADMIN" ||
                          user.locations.some(
                            (access) => access.id === sale.locationId && access.canWrite,
                          )) ? (
                          <ActionForm action={voidSaleAction} successMessage="Venta anulada y stock devuelto.">
                            <input type="hidden" name="saleId" value={sale.id} />
                            <ConfirmSubmit
                              confirmMessage={`¿Anular la venta ${sale.code}? Se devolverá el stock al inventario.`}
                              pendingLabel="Anulando…"
                              size="sm"
                              variant="ghost"
                              className={cn("text-red-600 hover:bg-red-50")}
                            >
                              Anular
                            </ConfirmSubmit>
                          </ActionForm>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}