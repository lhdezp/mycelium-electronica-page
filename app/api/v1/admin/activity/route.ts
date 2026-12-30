import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { apiJson, handleApi } from "@/lib/api/v1/http";
import { requireStaffPermission } from "@/lib/api/v1/admin/helpers";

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

const ACTION_TONES: Record<string, string> = {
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

export async function GET(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "REPORTS_READ");
    const url = new URL(request.url);
    const action = (url.searchParams.get("action") ?? "").trim();
    const entity = (url.searchParams.get("entity") ?? "").trim();
    const userId = (url.searchParams.get("userId") ?? "").trim();
    const from = (url.searchParams.get("from") ?? "").trim();
    const to = (url.searchParams.get("to") ?? "").trim();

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

    return apiJson({
      filters: { action, entity, userId, from, to },
      users,
      actions: actionGroups.map((entry) => ({
        value: entry.action,
        label: actionLabel(entry.action),
        count: entry._count._all,
      })),
      entities: entityGroups.map((entry) => ({
        value: entry.entity,
        count: entry._count._all,
      })),
      logs: logs.map((log) => ({
        id: log.id,
        createdAt: log.createdAt.toISOString(),
        action: log.action,
        actionLabel: actionLabel(log.action),
        tone: ACTION_TONES[log.action] ?? "slate",
        entity: log.entity,
        entityId: log.entityId,
        before: log.before,
        after: log.after,
        user: log.user ? { name: log.user.name, username: log.user.username } : null,
      })),
    });
  });
}
