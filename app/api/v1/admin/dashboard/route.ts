import { db } from "@/lib/db";
import { apiJson, handleApi } from "@/lib/api/v1/http";
import { can } from "@/lib/auth/current-user";
import { startOfMonthInTimeZone } from "@/lib/dates";
import { getGlobalInventoryOverview } from "@/lib/inventory";
import { getSettings } from "@/lib/settings";
import { requireStaff } from "@/lib/api/v1/admin/helpers";
import { toNumber } from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaff(request);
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

    return apiJson({
      activeItems,
      itemCount,
      totalUnits: inventoryOverview?.totalUnits ?? 0,
      pendingProposals,
      sales: salesMonth
        ? {
            monthTotal: toNumber(salesMonth._sum.total),
            monthCount: salesMonth._count,
            averageTicket: salesMonth._count
              ? toNumber(salesMonth._sum.total) / salesMonth._count
              : 0,
            recent: salesRecent.map((sale) => ({
              id: sale.id,
              code: sale.code,
              total: toNumber(sale.total),
              createdAt: sale.createdAt.toISOString(),
              location: { id: sale.locationId, name: sale.location.name },
              user: { id: sale.userId, name: sale.user.name },
            })),
          }
        : null,
      inventory: inventoryOverview
        ? {
            totalUnits: inventoryOverview.totalUnits,
            lowStock: lowStock.map((entry) => ({
              id: entry.id,
              name: entry.name,
              sku: entry.sku,
              total: entry.total,
              minTotal: entry.minTotal,
            })),
          }
        : null,
      permissions: {
        canSales,
        canInventory,
        canCatalogWrite: can(user, "CATALOG_WRITE"),
        canSalesWrite: can(user, "SALES_WRITE"),
        canAiUse: can(user, "AI_USE"),
      },
    });
  });
}
