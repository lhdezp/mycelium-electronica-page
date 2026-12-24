import { db } from "@/lib/db";
import { can, canWriteLocation, requirePermission } from "@/lib/auth-helpers";
import { PageHeader, StatCard } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { ActionForm } from "@/components/forms/action-form";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { finishServiceOrderAction } from "@/app/admin/servicios/actions";

export const dynamic = "force-dynamic";

const dateFormatter = new Intl.DateTimeFormat("es-419", {
  dateStyle: "short",
  timeStyle: "short",
});

const statusLabels: Record<string, string> = {
  PENDING: "Pendiente",
  FINISHED: "Finalizado",
  CANCELLED: "Cancelado",
};

const statusTones: Record<string, "amber" | "green" | "slate"> = {
  PENDING: "amber",
  FINISHED: "green",
  CANCELLED: "slate",
};

function parseStatus(value?: string) {
  return value === "finished" || value === "all" ? value : "pending";
}

export default async function ServiceOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ location?: string; status?: string }>;
}) {
  const user = await requirePermission("SALES_READ");
  const { location: locationParam, status: statusParam } = await searchParams;
  const status = parseStatus(statusParam);
  const canWrite = can(user, "SALES_WRITE");

  const locations =
    user.role === "ADMIN"
      ? await db.location.findMany({ where: { isActive: true }, orderBy: { name: "asc" } })
      : await db.location.findMany({
          where: { isActive: true, userAccess: { some: { userId: user.id } } },
          orderBy: { name: "asc" },
        });

  const selected = locations.find((entry) => entry.id === locationParam) ?? null;
  const scope = selected
    ? { locationId: { in: [selected.id] } }
    : user.role === "ADMIN"
      ? {}
      : { locationId: { in: locations.map((entry) => entry.id) } };

  const statusWhere =
    status === "pending"
      ? ({ status: "PENDING" } as const)
      : status === "finished"
        ? ({ status: "FINISHED" } as const)
        : {};

  const [orders, pendingCount, finishedCount] = await Promise.all([
    db.serviceOrder.findMany({
      where: { ...scope, ...statusWhere },
      include: {
        location: { select: { name: true } },
        sale: { select: { code: true, status: true } },
        item: { select: { name: true, sku: true } },
        createdBy: { select: { name: true } },
        finishedBy: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    db.serviceOrder.count({ where: { ...scope, status: "PENDING" } }),
    db.serviceOrder.count({ where: { ...scope, status: "FINISHED" } }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Servicios en taller"
        description="Prestaciones con ingreso de equipo: quedan pendientes por sede y se marcan como finalizadas cuando el trabajo termina."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Pendientes" value={String(pendingCount)} tone="amber" />
        <StatCard label="Finalizados" value={String(finishedCount)} tone="green" />
      </div>

      <form className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="min-w-0">
          <label
            htmlFor="filter-location"
            className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400"
          >
            Sede
          </label>
          <select
            id="filter-location"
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
          <label
            htmlFor="filter-status"
            className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400"
          >
            Estado
          </label>
          <select
            id="filter-status"
            name="status"
            defaultValue={status}
            className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm sm:w-auto"
          >
            <option value="pending">Pendientes</option>
            <option value="finished">Finalizados</option>
            <option value="all">Todos</option>
          </select>
        </div>
        <SubmitButton className="h-10 rounded-xl bg-brand-navy px-4 text-sm font-bold text-white hover:bg-brand-blue" pendingLabel="Filtrando…">
          Filtrar
        </SubmitButton>
      </form>

      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-extrabold text-brand-navy">Prestaciones</h2>
        </div>
        {orders.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500">
            No hay servicios con esos filtros.
          </div>
        ) : (
          <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[1000px] text-sm">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-bold">Servicio</th>
                  <th className="px-4 py-3 font-bold">Sede</th>
                  <th className="px-4 py-3 font-bold">Cliente</th>
                  <th className="px-4 py-3 font-bold">Venta</th>
                  <th className="px-4 py-3 font-bold">Ingreso</th>
                  <th className="px-4 py-3 font-bold">Estado</th>
                  <th className="px-4 py-3 font-bold">Finalizado</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => {
                  const writable = canWrite && canWriteLocation(user, order.locationId);
                  return (
                    <tr key={order.id} className={order.status === "CANCELLED" ? "opacity-60" : ""}>
                      <td className="px-4 py-3">
                        <p className="font-bold text-brand-navy">
                          {order.item?.name ?? "Servicio eliminado"}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {order.quantity > 1 ? `${order.quantity}x · ` : ""}
                          {order.item?.sku ?? "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{order.location.name}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p className="font-semibold text-slate-700">
                          {order.customerName ?? "Sin cliente"}
                        </p>
                        {order.customerPhone ? (
                          <p className="text-slate-400">{order.customerPhone}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {order.sale.code}
                        {order.sale.status === "VOID" ? " · anulada" : ""}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        <p>{dateFormatter.format(order.createdAt)}</p>
                        <p className="text-slate-400">{order.createdBy.name}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusTones[order.status] ?? "slate"}>
                          {statusLabels[order.status] ?? order.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {order.status === "FINISHED" && order.finishedAt ? (
                          <>
                            <p>{dateFormatter.format(order.finishedAt)}</p>
                            <p className="text-slate-400">{order.finishedBy?.name ?? "—"}</p>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {order.status === "PENDING" && writable ? (
                          <ActionForm
                            action={finishServiceOrderAction}
                            successMessage="Servicio marcado como finalizado."
                            className="inline-flex"
                          >
                            <input type="hidden" name="serviceOrderId" value={order.id} />
                            <ConfirmSubmit
                              confirmMessage={`¿Marcar como finalizado "${order.item?.name ?? "Servicio"}"?`}
                              pendingLabel="Finalizando…"
                              size="sm"
                              variant="outline"
                            >
                              Marcar finalizado
                            </ConfirmSubmit>
                          </ActionForm>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
