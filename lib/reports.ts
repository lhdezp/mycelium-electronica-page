import "server-only";
import { db } from "@/lib/db";

export type ReportRange = {
  from?: Date | null;
  to?: Date | null;
  locationId?: string | null;
  locationIds?: string[] | null;
};

function rangeWhere(range: ReportRange) {
  return {
    ...(range.locationId
      ? { locationId: range.locationId }
      : range.locationIds
        ? { locationId: { in: range.locationIds } }
        : {}),
    ...(range.from || range.to
      ? {
          createdAt: {
            ...(range.from ? { gte: range.from } : {}),
            ...(range.to ? { lte: range.to } : {}),
          },
        }
      : {}),
  };
}

export async function salesReport(range: ReportRange) {
  const sales = await db.sale.findMany({
    where: { status: "COMPLETED", ...rangeWhere(range) },
    include: { location: true, user: true, items: true },
    orderBy: { createdAt: "desc" },
  });

  const byLocation = new Map<
    string,
    { name: string; count: number; totalCents: number; discountCents: number }
  >();
  const byItem = new Map<
    string,
    { name: string; sku: string; kind: string; quantity: number; totalCents: number }
  >();
  const byUser = new Map<string, { name: string; count: number; totalCents: number }>();

  for (const sale of sales) {
    const location = byLocation.get(sale.locationId) ?? {
      name: sale.location.name,
      count: 0,
      totalCents: 0,
      discountCents: 0,
    };
    location.count += 1;
    location.totalCents += sale.totalCents;
    location.discountCents += sale.discountCents;
    byLocation.set(sale.locationId, location);

    const user = byUser.get(sale.userId) ?? {
      name: sale.user.name,
      count: 0,
      totalCents: 0,
    };
    user.count += 1;
    user.totalCents += sale.totalCents;
    byUser.set(sale.userId, user);

    for (const item of sale.items) {
      const key = item.itemId ?? `${item.sku}-${item.name}`;
      const entry = byItem.get(key) ?? {
        name: item.name,
        sku: item.sku,
        kind: item.kind,
        quantity: 0,
        totalCents: 0,
      };
      entry.quantity += item.quantity;
      entry.totalCents += item.lineTotalCents;
      byItem.set(key, entry);
    }
  }

  const totalCents = sales.reduce((sum, sale) => sum + sale.totalCents, 0);
  const discountCents = sales.reduce((sum, sale) => sum + sale.discountCents, 0);

  return {
    sales,
    totalCents,
    discountCents,
    count: sales.length,
    locations: Array.from(byLocation.values()).sort((a, b) => b.totalCents - a.totalCents),
    users: Array.from(byUser.values()).sort((a, b) => b.totalCents - a.totalCents),
    items: Array.from(byItem.values()).sort((a, b) => b.totalCents - a.totalCents).slice(0, 20),
  };
}
