import { db } from "@/lib/db";
import { getCurrentUser, can, canReadLocation } from "@/lib/auth-helpers";
import { getSettings } from "@/lib/settings";
import { endOfDayInTimeZone, startOfDayInTimeZone } from "@/lib/dates";
import { salesWorkbook } from "@/lib/xlsx";
import { slugify } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });
  if (!can(user, "REPORTS_READ") && !can(user, "SALES_READ")) {
    return Response.json({ error: "Sin permiso." }, { status: 403 });
  }

  const url = new URL(request.url);
  const locationId = url.searchParams.get("location");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  if (locationId && !canReadLocation(user, locationId)) {
    return Response.json({ error: "Sin acceso a esa sede." }, { status: 403 });
  }

  const settings = await getSettings();
  const fromDate = from ? startOfDayInTimeZone(from, settings.timezone) : null;
  const toDate = to ? endOfDayInTimeZone(to, settings.timezone) : null;

  const sales = await db.sale.findMany({
    where: {
      ...(locationId
        ? { locationId }
        : user.role === "ADMIN"
          ? {}
          : { locationId: { in: user.locations.map((entry) => entry.id) } }),
      ...(fromDate || toDate
        ? {
            createdAt: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          }
        : {}),
    },
    include: { location: true, user: true, items: true },
    orderBy: { createdAt: "desc" },
  });

  const rangeLabel = `${from ?? "inicio"} a ${to ?? "hoy"}`;
  const buffer = await salesWorkbook(sales, rangeLabel, settings.businessName);
  const fileBase = `ventas-${slugify(settings.businessName)}`;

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
