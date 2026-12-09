import "server-only";
import type { Prisma, AiModelCapability } from "@prisma/client";
import { db } from "@/lib/db";
import { readApiKey } from "@/lib/ai/provider";
import { listProviderModels } from "@/lib/ai/model-listing";

export type SyncCapabilityResult = {
  capability: AiModelCapability;
  count: number;
  ok: boolean;
  error?: string;
};

export type SyncResult = {
  provider: string;
  capabilities: SyncCapabilityResult[];
  fetchedAt: string;
};

// Re-sincroniza el catálogo de un proveedor: por capacidad, reemplaza el slice
// completo con lo que la API devuelve hoy. Eso cubre los tres casos de una vez:
// modelos nuevos se insertan, los que siguen se refrescan y los que ya no
// existen se eliminan.
export async function syncProviderCatalog(configId: string): Promise<SyncResult> {
  const config = await db.aiProviderConfig.findUnique({ where: { id: configId } });
  if (!config) throw new Error("Proveedor no encontrado.");

  const apiKey = readApiKey(config);
  if (!apiKey) {
    throw new Error(`Configura la clave del proveedor ${config.provider} para listar sus modelos.`);
  }

  const now = new Date();
  const capabilities: AiModelCapability[] = ["TEXT", "IMAGE"];
  const results: SyncCapabilityResult[] = [];

  for (const capability of capabilities) {
    try {
      const models = await listProviderModels(config.provider, apiKey, capability, config.baseUrl);
      await db.aiModelCatalog.deleteMany({ where: { configId: config.id, capability } });
      if (models.length > 0) {
        await db.aiModelCatalog.createMany({
          data: models.map((model) => ({
            configId: config.id,
            capability,
            modelId: model.modelId,
            label: model.label ?? null,
            pricing: model.pricing ? (model.pricing as Prisma.InputJsonValue) : undefined,
            fetchedAt: now,
          })),
        });
      }
      results.push({ capability, count: models.length, ok: true });
    } catch (error) {
      results.push({
        capability,
        count: 0,
        ok: false,
        error: error instanceof Error ? error.message : "Error al listar modelos.",
      });
    }
  }

  return { provider: config.provider, capabilities: results, fetchedAt: now.toISOString() };
}
