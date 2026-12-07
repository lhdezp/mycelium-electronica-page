import "server-only";
import { db } from "@/lib/db";
import { moneyToNumber } from "@/lib/money";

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
    { name: string; count: number; total: number; discount: number }
  >();
  const byItem = new Map<
    string,
    { name: string; sku: string; kind: string; quantity: number; total: number }
  >();
  const byUser = new Map<string, { name: string; count: number; total: number }>();

  for (const sale of sales) {
    const location = byLocation.get(sale.locationId) ?? {
      name: sale.location.name,
      count: 0,
      total: 0,
      discount: 0,
    };
    location.count += 1;
    location.total += moneyToNumber(sale.total);
    location.discount += moneyToNumber(sale.discount);
    byLocation.set(sale.locationId, location);

    const user = byUser.get(sale.userId) ?? {
      name: sale.user.name,
      count: 0,
      total: 0,
    };
    user.count += 1;
    user.total += moneyToNumber(sale.total);
    byUser.set(sale.userId, user);

    for (const item of sale.items) {
      const key = item.itemId ?? `${item.sku}-${item.name}`;
      const entry = byItem.get(key) ?? {
        name: item.name,
        sku: item.sku,
        kind: item.kind,
        quantity: 0,
        total: 0,
      };
      entry.quantity += item.quantity;
      entry.total += moneyToNumber(item.lineTotal);
      byItem.set(key, entry);
    }
  }

  const total = sales.reduce((sum, sale) => sum + moneyToNumber(sale.total), 0);
  const discount = sales.reduce((sum, sale) => sum + moneyToNumber(sale.discount), 0);

  return {
    sales,
    total,
    discount,
    count: sales.length,
    locations: Array.from(byLocation.values()).sort((a, b) => b.total - a.total),
    users: Array.from(byUser.values()).sort((a, b) => b.total - a.total),
    items: Array.from(byItem.values()).sort((a, b) => b.total - a.total).slice(0, 20),
  };
}
