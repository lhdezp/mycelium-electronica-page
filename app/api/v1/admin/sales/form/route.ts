import { db } from "@/lib/db";
import { apiJson, handleApi } from "@/lib/api/v1/http";
import { canWriteLocation } from "@/lib/auth/current-user";
import { getSettings } from "@/lib/settings";
import {
  optionalInt,
  requireStaffPermission,
  toNumber,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "SALES_WRITE");
    const locationParam = (new URL(request.url).searchParams.get("locationId") ?? "").trim();

    const locations = await db.location.findMany({
      where: user.role === "ADMIN" ? { isActive: true } : { isActive: true, userAccess: { some: { userId: user.id } } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
    const writable = locations.filter((entry) => canWriteLocation(user, entry.id));
    const selected = writable.find((entry) => entry.id === locationParam) ?? writable[0] ?? null;
    const settings = await getSettings();

    const items = selected
      ? await db.catalogItem.findMany({
          where: { isActive: true },
          orderBy: { name: "asc" },
          include: {
            inventory: { where: { locationId: selected.id }, select: { quantity: true } },
          },
        })
      : [];

    return apiJson({
      locations: writable,
      selectedLocationId: selected?.id ?? null,
      currency: settings.currency,
      exchangeRateCupPerUsd: settings.exchangeRateCupPerUsd,
      paymentMethods: ["CASH", "TRANSFER", "CARD", "OTHER"],
      items: items.map((item) => ({
        id: item.id,
        name: item.name,
        sku: item.sku,
        kind: item.kind,
        price: toNumber(item.price),
        cost: toNumber(item.cost),
        stock: item.inventory[0]?.quantity ?? 0,
        warrantyDays: optionalInt(item.warrantyDays) ?? null,
        durationMinutes: optionalInt(item.durationMinutes) ?? null,
      })),
    });
  });
}
