import { canAny, getCurrentUser } from "@/lib/auth-helpers";
import { buildOfflineBootstrap } from "@/lib/api/v1/offline-bootstrap";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });
  if (!canAny(user, ["INVENTORY_WRITE", "SALES_WRITE"])) {
    return Response.json({ error: "Sin permiso para operar offline." }, { status: 403 });
  }

  return Response.json(await buildOfflineBootstrap(user));
}
