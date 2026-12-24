import { db } from "@/lib/db";
import { can, canAny, getCurrentUser } from "@/lib/auth-helpers";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });
  if (!canAny(user, ["INVENTORY_WRITE", "SALES_WRITE"])) {
    return Response.json({ error: "Sin permiso para operar offline." }, { status: 403 });
  }

  const locations =
    user.role === "ADMIN"
      ? await db.location.findMany({ where: { isActive: true }, orderBy: { name: "asc" } })
      : await db.location.findMany({
          where: { isActive: true, userAccess: { some: { userId: user.id } } },
          orderBy: { name: "asc" },
        });

  const writable = locations.filter(
    (location) =>
      user.role === "ADMIN" ||
      user.locations.some((access) => access.id === location.id && access.canWrite),
  );

  const locationIds = writable.map((location) => location.id);
  const canSell = can(user, "SALES_WRITE");
  const now = new Date();

  const [items, inventory, prices, discounts, serviceOrders] = await Promise.all([
    db.catalogItem.findMany({
      where: { isActive: true },
      include: { category: true },
      orderBy: { name: "asc" },
    }),
    db.inventory.findMany({ where: { locationId: { in: locationIds } } }),
    db.locationItem.findMany({
      where: { locationId: { in: locationIds } },
      select: { locationId: true, itemId: true, priceOverride: true, isAvailable: true },
    }),
    db.discountGroup.findMany({
      where: {
        isActive: true,
        OR: [{ startsAt: null }, { startsAt: { lte: now } }],
        AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
      },
      include: { items: { select: { itemId: true } } },
      orderBy: { priority: "desc" },
    }),
    canSell
      ? db.serviceOrder.findMany({
          where: { locationId: { in: locationIds }, status: "PENDING" },
          include: {
            item: { select: { name: true, sku: true } },
            sale: { select: { code: true } },
            createdBy: { select: { name: true } },
          },
          orderBy: { createdAt: "asc" },
        })
      : Promise.resolve([]),
  ]);

  return Response.json({
    locations: writable.map((location) => ({
      id: location.id,
      name: location.name,
      canWrite: true,
    })),
    items: items.map((item) => ({
      id: item.id,
      name: item.name,
      sku: item.sku,
      kind: item.kind,
      price: Number(item.price),
      category: item.category?.name ?? "Sin categoría",
    })),
    inventory: inventory.map((entry) => ({
      locationId: entry.locationId,
      itemId: entry.itemId,
      quantity: entry.quantity,
      minQuantity: entry.minQuantity,
      version: entry.version,
    })),
    prices: prices.map((entry) => ({
      locationId: entry.locationId,
      itemId: entry.itemId,
      price: entry.priceOverride == null ? null : Number(entry.priceOverride),
      isAvailable: entry.isAvailable,
    })),
    discounts: discounts.map((group) => ({
      id: group.id,
      name: group.name,
      type: group.type,
      value: Number(group.value),
      minQuantity: group.minQuantity,
      priority: group.priority,
      stackable: group.stackable,
      isActive: group.isActive,
      startsAt: group.startsAt ? group.startsAt.toISOString() : null,
      endsAt: group.endsAt ? group.endsAt.toISOString() : null,
      itemIds: group.items.map((entry) => entry.itemId),
    })),
    serviceOrders: serviceOrders.map((order) => ({
      id: order.id,
      locationId: order.locationId,
      itemName: order.item?.name ?? "Servicio",
      sku: order.item?.sku ?? "",
      quantity: order.quantity,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      saleCode: order.sale.code,
      createdByName: order.createdBy.name,
      createdAt: order.createdAt.toISOString(),
    })),
  });
}
