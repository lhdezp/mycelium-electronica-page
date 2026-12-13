import { getCurrentUser, can } from "@/lib/auth-helpers";
import { catalogWorkbook } from "@/lib/xlsx";
import { getSettings } from "@/lib/settings";
import { slugify } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });
  if (!can(user, "CATALOG_READ")) {
    return Response.json({ error: "Sin permiso." }, { status: 403 });
  }

  const settings = await getSettings();
  const buffer = await catalogWorkbook(settings.businessName);

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="catalogo-${slugify(
        settings.businessName,
      )}-${new Date().toISOString().slice(0, 10)}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
