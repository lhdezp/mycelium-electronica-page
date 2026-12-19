import { db } from "@/lib/db";
import { getCurrentUser, can, canReadLocation } from "@/lib/auth-helpers";
import { getSettings } from "@/lib/settings";
import { inventoryWorkbook } from "@/lib/xlsx";
import { slugify } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });
  if (!can(user, "INVENTORY_READ") && !can(user, "REPORTS_READ")) {
    return Response.json({ error: "Sin permiso." }, { status: 403 });
  }

  const url = new URL(request.url);
  const locationId = url.searchParams.get("location");

  if (locationId && !canReadLocation(user, locationId)) {
    return Response.json({ error: "Sin acceso a esa sede." }, { status: 403 });
  }

  const locationIds =
    user.role === "ADMIN"
      ? locationId
        ? [locationId]
        : null
      : locationId && canReadLocation(user, locationId)
        ? [locationId]
        : user.locations.map((entry) => entry.id);

  const settings = await getSettings();
  const buffer = await inventoryWorkbook(locationIds, settings.businessName);
  const fileBase = `inventario-${slugify(settings.businessName)}`;

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileBase}-${new Date()
        .toISOString()
        .slice(0, 10)}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
