import { z } from "zod";
import { apiJson, handleApi, readJsonBody } from "@/lib/api/v1/http";
import { refreshMobileSession } from "@/lib/mobile-auth/sessions";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  refreshToken: z.string().min(20).max(256),
});

export async function POST(request: Request) {
  return handleApi(async () => {
    const body = bodySchema.parse(await readJsonBody(request));
    const result = await refreshMobileSession(body.refreshToken);
    return apiJson(result);
  });
}
