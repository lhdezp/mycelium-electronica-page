import { db } from "@/lib/db";
import { getCurrentUser, can } from "@/lib/auth-helpers";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });
  if (!can(user, "INVENTORY_READ") && !can(user, "SALES_WRITE")) {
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

  const [items, inventory] = await Promise.all([
    db.catalogItem.findMany({
      where: { isActive: true },
      include: { category: true },
      orderBy: { name: "asc" },
    }),
    db.inventory.findMany({ where: { locationId: { in: locationIds } } }),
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
      priceCents: item.priceCents,
      category: item.category.name,
    })),
    inventory: inventory.map((entry) => ({
      locationId: entry.locationId,
      itemId: entry.itemId,
      quantity: entry.quantity,
      version: entry.version,
    })),
  });
}
