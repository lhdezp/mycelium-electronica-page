import { getCurrentUser } from "@/lib/auth-helpers";
import { processSyncOperations } from "@/lib/api/v1/sync-batch";
import { syncSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });

  let operations: ReturnType<typeof syncSchema.parse>["operations"];
  try {
    operations = syncSchema.parse(await request.json()).operations;
  } catch {
    return Response.json({ error: "El lote de sincronización no es válido." }, { status: 400 });
  }

  return Response.json({ results: await processSyncOperations(user, operations) });
}
