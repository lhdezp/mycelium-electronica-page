import { apiJson, handleApi, readJsonBody } from "@/lib/api/v1/http";
import { processSyncOperations } from "@/lib/api/v1/sync-batch";
import { requireMobileAuth } from "@/lib/mobile-auth/sessions";
import { syncSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Bearer-authenticated offline operations batch (same semantics as /api/sync). */
export async function POST(request: Request) {
  return handleApi(async () => {
    const { user } = await requireMobileAuth(request);
    const { operations } = syncSchema.parse(await readJsonBody(request));
    return apiJson({ results: await processSyncOperations(user, operations) });
  });
}
