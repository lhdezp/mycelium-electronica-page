import "server-only";
import { db } from "@/lib/db";
import { moneyToNumber } from "@/lib/money";
import type { ItemKind, StockMovementType } from "@prisma/client";

export type ReportRange = {
  from?: Date | null;
  to?: Date | null;
  locationId?: string | null;
  locationIds?: string[] | null;
};

export type ProductFilter = {
  kind?: ItemKind | null;
  categoryId?: string | null;
};

export type MovementFilter = {
  type?: StockMovementType | null;
  itemId?: string | null;
  userId?: string | null;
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

/**
 * Extended product sales report with full ranking, category filtering,
 * and period comparison for trend analysis.
 */
export async function productSalesReport(
  range: ReportRange,
  filter?: ProductFilter,
) {
  const sales = await db.sale.findMany({
    where: { status: "COMPLETED", ...rangeWhere(range) },
    include: { items: { include: { item: { include: { category: true } } } } },
  });

  const byProduct = new Map<
    string,
    {
      id: string | null;
      name: string;
      sku: string;
      kind: string;
      categoryId: string | null;
      categoryName: string | null;
      quantity: number;
      total: number;
      salesCount: number;
    }
  >();

  for (const sale of sales) {
    for (const item of sale.items) {
      // Apply kind filter
      if (filter?.kind && item.kind !== filter.kind) continue;
      // Apply category filter
      if (filter?.categoryId && item.item?.categoryId !== filter.categoryId) continue;

      const key = item.itemId ?? `${item.sku}-${item.name}`;
      const entry = byProduct.get(key) ?? {
        id: item.itemId,
        name: item.name,
        sku: item.sku,
        kind: item.kind,
        categoryId: item.item?.categoryId ?? null,
        categoryName: item.item?.category?.name ?? null,
        quantity: 0,
        total: 0,
        salesCount: 0,
      };
      entry.quantity += item.quantity;
      entry.total += moneyToNumber(item.lineTotal);
      entry.salesCount += 1;
      byProduct.set(key, entry);
    }
  }

  const items = Array.from(byProduct.values()).sort((a, b) => b.total - a.total);
  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalRevenue = items.reduce((sum, item) => sum + item.total, 0);

  return {
    items,
    totalUnits,
    totalRevenue,
    distinctProducts: items.length,
  };
}

/**
 * Compare two periods and return growth metrics.
 */
export async function salesComparisonReport(
  currentRange: ReportRange,
  previousRange: ReportRange,
) {
  const [current, previous] = await Promise.all([
    salesReport(currentRange),
    salesReport(previousRange),
  ]);

  const revenueGrowth = previous.total > 0
    ? ((current.total - previous.total) / previous.total) * 100
    : current.total > 0 ? 100 : 0;

  const countGrowth = previous.count > 0
    ? ((current.count - previous.count) / previous.count) * 100
    : current.count > 0 ? 100 : 0;

  const avgTicket = current.count > 0 ? current.total / current.count : 0;
  const prevAvgTicket = previous.count > 0 ? previous.total / previous.count : 0;
  const avgTicketGrowth = prevAvgTicket > 0
    ? ((avgTicket - prevAvgTicket) / prevAvgTicket) * 100
    : avgTicket > 0 ? 100 : 0;

  return {
    current,
    previous,
    revenueGrowth,
    countGrowth,
    avgTicketGrowth,
  };
}

/**
 * Inventory report with current stock levels by location.
 */
export async function inventoryReport(locationIds?: string[] | null) {
  const [locations, products] = await Promise.all([
    db.location.findMany({
      where: locationIds
        ? { isActive: true, id: { in: locationIds } }
        : { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    db.catalogItem.findMany({
      where: { kind: "PRODUCT", isActive: true },
      include: {
        category: { select: { id: true, name: true } },
        inventory: {
          where: locationIds
            ? { locationId: { in: locationIds } }
            : { location: { isActive: true } },
          include: { location: { select: { id: true, name: true } } },
        },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const rows = products.map((item) => {
    const byLocation = item.inventory.map((inv) => ({
      locationId: inv.locationId,
      locationName: inv.location.name,
      quantity: inv.quantity,
      minQuantity: inv.minQuantity,
      isLow: inv.quantity <= inv.minQuantity,
    }));

    const totalQuantity = byLocation.reduce((sum, loc) => sum + loc.quantity, 0);
    const totalMin = byLocation.reduce((sum, loc) => sum + loc.minQuantity, 0);
    const lowLocations = byLocation.filter((loc) => loc.isLow);

    return {
      id: item.id,
      name: item.name,
      sku: item.sku,
      categoryId: item.category?.id ?? null,
      categoryName: item.category?.name ?? null,
      totalQuantity,
      totalMin,
      isLow: totalQuantity <= totalMin,
      lowLocationCount: lowLocations.length,
      byLocation,
    };
  });

  return {
    locations,
    rows,
    totalProducts: rows.length,
    totalUnits: rows.reduce((sum, row) => sum + row.totalQuantity, 0),
    lowStockCount: rows.filter((row) => row.isLow).length,
  };
}

/**
 * Stock movement history report with full filtering.
 */
export async function stockMovementReport(
  range: ReportRange,
  filter?: MovementFilter,
) {
  const movements = await db.stockMovement.findMany({
    where: {
      ...rangeWhere(range),
      ...(filter?.type ? { type: filter.type } : {}),
      ...(filter?.itemId ? { itemId: filter.itemId } : {}),
      ...(filter?.userId ? { userId: filter.userId } : {}),
    },
    include: {
      item: { select: { id: true, name: true, sku: true } },
      location: { select: { id: true, name: true } },
      user: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  const byType = new Map<string, { count: number; quantity: number }>();
  for (const movement of movements) {
    const entry = byType.get(movement.type) ?? { count: 0, quantity: 0 };
    entry.count += 1;
    entry.quantity += Math.abs(movement.quantity);
    byType.set(movement.type, entry);
  }

  return {
    movements,
    byType: Array.from(byType.entries()).map(([type, data]) => ({
      type,
      count: data.count,
      quantity: data.quantity,
    })),
    total: movements.length,
  };
}

/**
 * Daily sales aggregation for charts/trends.
 */
export async function dailySalesReport(range: ReportRange) {
  const sales = await db.sale.findMany({
    where: { status: "COMPLETED", ...rangeWhere(range) },
    select: { createdAt: true, total: true, locationId: true },
    orderBy: { createdAt: "asc" },
  });

  const byDate = new Map<string, { date: string; count: number; total: number }>();
  for (const sale of sales) {
    const dateKey = sale.createdAt.toISOString().slice(0, 10);
    const entry = byDate.get(dateKey) ?? {
      date: dateKey,
      count: 0,
      total: 0,
    };
    entry.count += 1;
    entry.total += moneyToNumber(sale.total);
    byDate.set(dateKey, entry);
  }

  return {
    daily: Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date)),
    totalDays: byDate.size,
  };
}

/**
 * Sales by payment method breakdown.
 */
export async function paymentMethodReport(range: ReportRange) {
  const sales = await db.sale.findMany({
    where: { status: "COMPLETED", ...rangeWhere(range) },
    select: { paymentMethod: true, total: true },
  });

  const byMethod = new Map<string, { method: string; count: number; total: number }>();
  for (const sale of sales) {
    const entry = byMethod.get(sale.paymentMethod) ?? {
      method: sale.paymentMethod,
      count: 0,
      total: 0,
    };
    entry.count += 1;
    entry.total += moneyToNumber(sale.total);
    byMethod.set(sale.paymentMethod, entry);
  }

  return {
    methods: Array.from(byMethod.values()).sort((a, b) => b.total - a.total),
    total: sales.length,
  };
}
