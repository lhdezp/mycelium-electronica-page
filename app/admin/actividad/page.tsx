import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader, EmptyState } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";

export const dynamic = "force-dynamic";

const ACTION_LABELS: Record<string, string> = {
  PRODUCT_DELETED: "Producto eliminado",
  PRODUCT_DEACTIVATED: "Producto desactivado",
  CATEGORY_DELETED: "Categoría eliminada",
  CATEGORY_DEACTIVATED: "Categoría desactivada",
  CATEGORY_CASCADE_DELETED: "Categoría eliminada (cascada)",
  CATEGORY_CASCADE_DEACTIVATED: "Categoría desactivada (cascada)",
  LOCATION_DELETED: "Sede eliminada",
  LOCATION_DEACTIVATED: "Sede desactivada",
  LOCATION_STOCK_TRANSFERRED: "Stock transferido entre sedes",
  USER_CREATE: "Usuario creado",
  USER_UPDATE: "Usuario actualizado",
  USER_DEACTIVATE: "Usuario desactivado",
};

const ACTION_TONES: Record<
  string,
  "blue" | "green" | "navy" | "amber" | "red" | "slate"
> = {
  PRODUCT_DELETED: "red",
  PRODUCT_DEACTIVATED: "amber",
  CATEGORY_DELETED: "red",
  CATEGORY_DEACTIVATED: "amber",
  CATEGORY_CASCADE_DELETED: "red",
  CATEGORY_CASCADE_DEACTIVATED: "amber",
  LOCATION_DELETED: "red",
  LOCATION_DEACTIVATED: "amber",
  LOCATION_STOCK_TRANSFERRED: "blue",
  USER_CREATE: "green",
  USER_UPDATE: "blue",
  USER_DEACTIVATE: "amber",
};

function actionLabel(action: string) {
  return ACTION_LABELS[action] ?? action.replaceAll("_", " ").toLowerCase();
}

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{
    action?: string;
    entity?: string;
    userId?: string;
    from?: string;
    to?: string;
  }>;
}) {
  await requirePermission("REPORTS_READ");
  const { action, entity, userId, from, to } = await searchParams;

  const fromDate = from ? new Date(`${from}T00:00:00`) : null;
  const toDate = to ? new Date(`${to}T23:59:59`) : null;

  const where: Prisma.AuditLogWhereInput = {
    ...(action ? { action } : {}),
    ...(entity ? { entity } : {}),
    ...(userId ? { userId } : {}),
    ...(fromDate || toDate
      ? {
          createdAt: {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lte: toDate } : {}),
          },
        }
      : {}),
  };

  const [logs, actionGroups, entityGroups, users] = await Promise.all([
    db.auditLog.findMany({
      where,
      include: { user: { select: { name: true, username: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.auditLog.groupBy({ by: ["action"], _count: { _all: true }, orderBy: { action: "asc" } }),
    db.auditLog.groupBy({ by: ["entity"], _count: { _all: true }, orderBy: { entity: "asc" } }),
    db.user.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Actividad"
        description="Registro de operaciones: quién las hizo, sobre qué y cuándo. Se conserva aunque después se elimine el usuario o el registro."
      />

      <form className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label
            htmlFor="filter-action"
            className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400"
          >
            Acción
          </label>
          <select
            id="filter-action"
            name="action"
            defaultValue={action ?? ""}
            className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm"
          >
            <option value="">Todas</option>
            {actionGroups.map((entry) => (
              <option key={entry.action} value={entry.action}>
                {actionLabel(entry.action)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor="filter-entity"
            className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400"
          >
            Entidad
          </label>
          <select
            id="filter-entity"
            name="entity"
            defaultValue={entity ?? ""}
            className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm"
          >
            <option value="">Todas</option>
            {entityGroups.map((entry) => (
              <option key={entry.entity} value={entry.entity}>
                {entry.entity}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor="filter-user"
            className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400"
          >
            Usuario
          </label>
          <select
            id="filter-user"
            name="userId"
            defaultValue={userId ?? ""}
            className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm"
          >
            <option value="">Todos</option>
            {users.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor="filter-from"
            className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400"
          >
            Desde
          </label>
          <input
            id="filter-from"
            type="date"
            name="from"
            defaultValue={from ?? ""}
            className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="filter-to"
            className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400"
          >
            Hasta
          </label>
          <input
            id="filter-to"
            type="date"
            name="to"
            defaultValue={to ?? ""}
            className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm"
          />
        </div>
        <div className="flex items-end lg:col-span-6">
          <SubmitButton className="w-full sm:w-auto" pendingLabel="Filtrando…">
            Filtrar
          </SubmitButton>
        </div>
      </form>

      {logs.length === 0 ? (
        <EmptyState
          title="Sin actividad"
          description="No hay operaciones registradas con esos filtros."
        />
      ) : (
        <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-bold">Fecha</th>
                  <th className="px-4 py-3 font-bold">Usuario</th>
                  <th className="px-4 py-3 font-bold">Acción</th>
                  <th className="px-4 py-3 font-bold">Entidad</th>
                  <th className="px-4 py-3 font-bold">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="align-top hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {new Intl.DateTimeFormat("es-419", {
                        dateStyle: "short",
                        timeStyle: "short",
                      }).format(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      {log.user ? (
                        <div className="min-w-0">
                          <p className="break-words font-semibold text-brand-navy">{log.user.name}</p>
                          <p className="text-[11px] text-slate-400">@{log.user.username}</p>
                        </div>
                      ) : (
                        <span className="text-slate-400">Sistema</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={ACTION_TONES[log.action] ?? "slate"}>
                        {actionLabel(log.action)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <span className="font-semibold">{log.entity}</span>
                      {log.entityId ? (
                        <span className="block break-all text-[11px] text-slate-400">
                          {log.entityId}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      {log.before || log.after ? (
                        <details>
                          <summary className="cursor-pointer text-xs font-bold text-brand-blue">
                            Ver detalle
                          </summary>
                          <pre className="mt-2 max-h-52 max-w-[420px] overflow-auto rounded-lg bg-slate-50 p-2 text-[11px] leading-5 text-slate-600">
                            {JSON.stringify({ before: log.before, after: log.after }, null, 2)}
                          </pre>
                        </details>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
