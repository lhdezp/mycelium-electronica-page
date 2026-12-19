import { db } from "@/lib/db";
import { getCurrentUser, can, canReadLocation } from "@/lib/auth-helpers";
import { getSettings } from "@/lib/settings";
import { endOfDayInTimeZone, startOfDayInTimeZone } from "@/lib/dates";
import { productSalesReport } from "@/lib/reports";
import { productSalesWorkbook } from "@/lib/xlsx";
import { slugify } from "@/lib/utils";
import type { ItemKind } from "@prisma/client";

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
  const kind = url.searchParams.get("kind") as ItemKind | null;
  const categoryId = url.searchParams.get("category");

  if (locationId && !canReadLocation(user, locationId)) {
    return Response.json({ error: "Sin acceso a esa sede." }, { status: 403 });
  }

  const settings = await getSettings();
  const fromDate = from ? startOfDayInTimeZone(from, settings.timezone) : null;
  const toDate = to ? endOfDayInTimeZone(to, settings.timezone) : null;

  const report = await productSalesReport(
    {
      locationId,
      locationIds:
        user.role === "ADMIN"
          ? null
          : user.locations.map((entry) => entry.id),
      from: fromDate,
      to: toDate,
    },
    {
      kind: kind ?? undefined,
      categoryId: categoryId ?? undefined,
    },
  );

  const rangeLabel = `${from ?? "inicio"} a ${to ?? "hoy"}`;
  const buffer = await productSalesWorkbook(report.items, rangeLabel, settings.businessName);
  const fileBase = `productos-vendidos-${slugify(settings.businessName)}`;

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
