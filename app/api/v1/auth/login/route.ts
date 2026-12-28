import { z } from "zod";
import { apiJson, handleApi, readJsonBody } from "@/lib/api/v1/http";
import { clientIp } from "@/lib/ai/rate-limit";
import { loginMobile } from "@/lib/mobile-auth/sessions";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  username: z.string().min(1).max(60),
  password: z.string().min(1).max(200),
  device: z
    .object({
      label: z.string().max(80).optional(),
      platform: z.enum(["android", "ios", "web", "unknown"]).optional(),
      appVersion: z.string().max(30).optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  return handleApi(async () => {
    const body = bodySchema.parse(await readJsonBody(request));
    const result = await loginMobile({
      username: body.username,
      password: body.password,
      device: body.device,
      ip: clientIp(request),
    });
    return apiJson(result);
  });
}
