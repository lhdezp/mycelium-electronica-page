import { apiJson, handleApi } from "@/lib/api/v1/http";
import { requireMobileAuth } from "@/lib/mobile-auth/sessions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleApi(async () => {
    const { user } = await requireMobileAuth(request);
    return apiJson({ user });
  });
}
