import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { buildOfflineBootstrap } from "@/lib/api/v1/offline-bootstrap";
import { canAny } from "@/lib/auth/current-user";
import { requireMobileAuth } from "@/lib/mobile-auth/sessions";

export const dynamic = "force-dynamic";

/** Bearer-authenticated offline snapshot for the mobile staff workspace. */
export async function GET(request: Request) {
  return handleApi(async () => {
    const { user } = await requireMobileAuth(request);
    if (!canAny(user, ["INVENTORY_WRITE", "SALES_WRITE"])) {
      throw ApiError.forbidden("Sin permiso para operar offline.");
    }
    return apiJson(await buildOfflineBootstrap(user));
  });
}
