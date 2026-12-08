import { db } from "@/lib/db";
import { can, canReadLocation, getCurrentUser } from "@/lib/auth-helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });
  if (
    !can(user, "INVENTORY_READ") &&
    !can(user, "SALES_READ") &&
    !can(user, "SALES_WRITE")
  ) {
    return Response.json({ error: "Sin permiso para consultar stock." }, { status: 403 });
  }

  const locationId = new URL(request.url).searchParams.get("locationId") ?? "";
  if (!locationId) {
    return Response.json({ error: "Falta la sede." }, { status: 400 });
  }
  if (!canReadLocation(user, locationId)) {
    return Response.json({ error: "Sin acceso a esa sede." }, { status: 403 });
  }

  const inventory = await db.inventory.findMany({
    where: { locationId },
    select: { itemId: true, quantity: true },
  });

  return Response.json({
    locationId,
    stock: Object.fromEntries(inventory.map((entry) => [entry.itemId, entry.quantity])),
  });
}
