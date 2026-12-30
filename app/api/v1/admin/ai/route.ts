import { generateText } from "ai";
import type { AiModelCapability, AiProvider } from "@prisma/client";
import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { encryptSecret, hasEncryptionKey } from "@/lib/ai/crypto";
import { buildModelForTest, readApiKey } from "@/lib/ai/provider";
import { normalizeBaseUrl } from "@/lib/ai/base-url";
import { syncProviderCatalog } from "@/lib/ai/model-sync";
import {
  asBoolean,
  asNumber,
  jsonBody,
  requireStaffPermission,
  trimmed,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PROVIDERS = ["OPENAI", "OPENROUTER", "GOOGLE", "AGNES"] as const;
const CAPABILITIES = ["TEXT", "IMAGE"] as const;

function readProvider(value: unknown): AiProvider {
  const provider = trimmed(value, "OPENAI");
  return (PROVIDERS as readonly string[]).includes(provider)
    ? (provider as AiProvider)
    : "OPENAI";
}

function readCapability(
  value: unknown,
  fallback: AiModelCapability = "TEXT",
): AiModelCapability {
  const capability = trimmed(value, fallback);
  return (CAPABILITIES as readonly string[]).includes(capability)
    ? (capability as AiModelCapability)
    : fallback;
}

export async function GET(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "AI_CONFIG_MANAGE");
    const [configs, catalog] = await Promise.all([
      db.aiProviderConfig.findMany({
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        include: { models: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] } },
      }),
      db.aiModelCatalog.findMany({ orderBy: { modelId: "asc" } }),
    ]);

    const catalogEntries = catalog.map((entry) => ({
      id: entry.id,
      configId: entry.configId,
      capability: entry.capability,
      modelId: entry.modelId,
      label: entry.label,
      pricing: entry.pricing,
      fetchedAt: entry.fetchedAt.toISOString(),
    }));

    return apiJson({
      hasEncryptionKey: hasEncryptionKey(),
      providers: PROVIDERS,
      capabilities: CAPABILITIES,
      configs: configs.map((config) => ({
        id: config.id,
        provider: config.provider,
        label: config.label,
        baseUrl: config.baseUrl,
        hasKey: Boolean(config.apiKeyCipher),
        isEnabled: config.isEnabled,
        isDefault: config.isDefault,
        temperature: config.temperature,
        maxOutputTokens: config.maxOutputTokens,
        monthlyBudget: Number(config.monthlyBudget),
        lastStatus: config.lastStatus,
        lastError: config.lastError,
        lastCheckedAt: config.lastCheckedAt ? config.lastCheckedAt.toISOString() : null,
        createdAt: config.createdAt.toISOString(),
        models: config.models.map((model) => ({
          id: model.id,
          configId: model.configId,
          modelId: model.modelId,
          capability: model.capability,
          label: model.label,
          isDefault: model.isDefault,
        })),
        catalog: {
          TEXT: catalogEntries
            .filter((entry) => entry.configId === config.id && entry.capability === "TEXT")
            .map((entry) => ({
              modelId: entry.modelId,
              label: entry.label,
              pricing: entry.pricing,
              fetchedAt: entry.fetchedAt,
            })),
          IMAGE: catalogEntries
            .filter((entry) => entry.configId === config.id && entry.capability === "IMAGE")
            .map((entry) => ({
              modelId: entry.modelId,
              label: entry.label,
              pricing: entry.pricing,
              fetchedAt: entry.fetchedAt,
            })),
        },
      })),
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "AI_CONFIG_MANAGE");
    const body = await jsonBody(request);
    const action = trimmed(body.action);

    if (action === "save-provider") {
      const id = trimmed(body.id);
      const provider = readProvider(body.provider);
      const label = trimmed(body.label) || provider;
      const apiKey = trimmed(body.apiKey);
      const baseUrl =
        provider === "OPENAI" ? normalizeBaseUrl(trimmed(body.baseUrl)) : null;
      const isEnabled = asBoolean(body.isEnabled, false);
      const isDefault = asBoolean(body.isDefault, false);
      const temperature = Math.min(2, Math.max(0, asNumber(body.temperature, 0.4)));
      const maxOutputTokens = Math.max(
        100,
        Math.min(8000, Math.trunc(asNumber(body.maxOutputTokens, 1200))),
      );
      const monthlyBudget = Math.max(0, asNumber(body.monthlyBudget, 0));
      const initialCapability = readCapability(body.initialCapability);
      const initialModelId = trimmed(body.initialModelId);

      let secret: { cipher: string; iv: string; tag: string } | null = null;
      if (apiKey) {
        if (!hasEncryptionKey()) {
          throw ApiError.badRequest("Configura ENCRYPTION_KEY antes de guardar claves de IA.");
        }
        secret = encryptSecret(apiKey);
      }

      const data = {
        provider,
        label,
        baseUrl,
        isEnabled,
        isDefault,
        temperature,
        maxOutputTokens,
        monthlyBudget,
        ...(secret
          ? {
              apiKeyCipher: secret.cipher,
              apiKeyIv: secret.iv,
              apiKeyTag: secret.tag,
              lastStatus: "UNKNOWN" as const,
              lastError: null,
            }
          : {}),
      };

      const previous = id
        ? await db.aiProviderConfig.findUnique({
            where: { id },
            select: { baseUrl: true },
          })
        : null;
      if (id && !previous) throw ApiError.notFound("El proveedor ya no existe.");

      if (isDefault) {
        await db.aiProviderConfig.updateMany({
          where: { NOT: { id } },
          data: { isDefault: false },
        });
      }

      let configId = id;
      if (id) {
        await db.aiProviderConfig.update({ where: { id }, data });
      } else {
        const created = await db.aiProviderConfig.create({ data });
        configId = created.id;
      }

      if (configId && initialModelId) {
        await db.aiModel.upsert({
          where: {
            configId_capability_modelId: {
              configId,
              capability: initialCapability,
              modelId: initialModelId,
            },
          },
          update: {},
          create: {
            configId,
            capability: initialCapability,
            modelId: initialModelId,
            isDefault: true,
          },
        });
      }

      const shouldSync = !id || apiKey.length > 0 || (previous?.baseUrl ?? null) !== baseUrl;
      if (configId && shouldSync) {
        try {
          await syncProviderCatalog(configId);
        } catch {
          // Best-effort: listing failures never block saving.
        }
      }

      return apiJson({
        id: configId,
        message: id ? "Proveedor actualizado." : "Proveedor creado.",
      });
    }

    if (action === "save-model") {
      const configId = trimmed(body.configId);
      const capability = readCapability(body.capability);
      const modelId = trimmed(body.modelId);
      const isDefault = asBoolean(body.isDefault, false);
      const label = trimmed(body.label) || null;
      if (!configId || !modelId) throw ApiError.badRequest("Faltan datos del modelo.");

      const config = await db.aiProviderConfig.findUnique({ where: { id: configId } });
      if (!config) throw ApiError.notFound("El proveedor ya no existe.");

      if (isDefault) {
        await db.aiModel.updateMany({
          where: { configId, capability },
          data: { isDefault: false },
        });
      }
      await db.aiModel.upsert({
        where: { configId_capability_modelId: { configId, capability, modelId } },
        update: { isDefault, label },
        create: { configId, capability, modelId, isDefault, label },
      });
      return apiJson({ message: "Modelo guardado." });
    }

    if (action === "set-default-model") {
      const configId = trimmed(body.configId);
      const capability = readCapability(body.capability);
      const modelId = trimmed(body.modelId);
      if (!configId || !modelId) throw ApiError.badRequest("Faltan datos del modelo.");

      await db.aiModel.updateMany({
        where: { configId, capability, NOT: { modelId } },
        data: { isDefault: false },
      });
      await db.aiModel.updateMany({
        where: { configId, capability, modelId },
        data: { isDefault: true },
      });
      return apiJson({ message: "Modelo predeterminado actualizado." });
    }

    if (action === "remove-model") {
      const id = trimmed(body.id);
      const configId = trimmed(body.configId);
      if (!id || !configId) throw ApiError.badRequest("Modelo inválido.");
      await db.aiModel.deleteMany({ where: { id, configId } });
      return apiJson({ message: "Modelo quitado." });
    }

    if (action === "pin-model") {
      const configId = trimmed(body.configId);
      const capability = readCapability(body.capability);
      const modelId = trimmed(body.modelId);
      const enabled = asBoolean(body.enabled, false);
      if (!configId || !modelId) throw ApiError.badRequest("Faltan datos del modelo.");

      const config = await db.aiProviderConfig.findUnique({ where: { id: configId } });
      if (!config) throw ApiError.notFound("El proveedor ya no existe.");

      if (enabled) {
        const hasDefault = await db.aiModel.findFirst({
          where: { configId, capability, isDefault: true },
          select: { id: true },
        });
        await db.aiModel.upsert({
          where: { configId_capability_modelId: { configId, capability, modelId } },
          update: {},
          create: { configId, capability, modelId, isDefault: !hasDefault },
        });
      } else {
        await db.aiModel.deleteMany({ where: { configId, capability, modelId } });
      }
      return apiJson({ message: enabled ? "Modelo habilitado." : "Modelo deshabilitado." });
    }

    if (action === "toggle-provider") {
      const id = trimmed(body.id);
      if (!id) throw ApiError.badRequest("Proveedor inválido.");
      const config = await db.aiProviderConfig.findUnique({ where: { id } });
      if (!config) throw ApiError.notFound("El proveedor ya no existe.");
      await db.aiProviderConfig.update({
        where: { id },
        data: {
          isEnabled: !config.isEnabled,
          lastStatus: !config.isEnabled ? "UNKNOWN" : "DISABLED",
        },
      });
      return apiJson({
        message: config.isEnabled ? "Proveedor deshabilitado." : "Proveedor habilitado.",
      });
    }

    if (action === "delete-provider") {
      const id = trimmed(body.id);
      if (!id) throw ApiError.badRequest("Proveedor inválido.");
      await db.aiProviderConfig.deleteMany({ where: { id } });
      return apiJson({ message: "Proveedor eliminado." });
    }

    if (action === "test-provider") {
      const id = trimmed(body.id);
      if (!id) throw ApiError.badRequest("Proveedor inválido.");

      const config = await db.aiProviderConfig.findUnique({
        where: { id },
        include: {
          models: {
            where: { capability: "TEXT" },
            orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
          },
        },
      });
      if (!config) throw ApiError.notFound("El proveedor ya no existe.");

      const apiKey = readApiKey(config);
      if (!apiKey) {
        await db.aiProviderConfig.update({
          where: { id },
          data: {
            lastStatus: "INVALID_KEY",
            lastError: "Sin clave configurada.",
            lastCheckedAt: new Date(),
          },
        });
        throw ApiError.badRequest("Sin clave configurada.");
      }

      const model = config.models[0];
      if (!model) {
        await db.aiProviderConfig.update({
          where: { id },
          data: {
            lastStatus: "UNKNOWN",
            lastError: "Sin modelo de texto para probar.",
            lastCheckedAt: new Date(),
          },
        });
        throw ApiError.badRequest("Sin modelo de texto para probar.");
      }

      try {
        await generateText({
          model: buildModelForTest(config.provider, apiKey, model.modelId, config.baseUrl),
          prompt: "Responde únicamente con la palabra OK.",
          maxOutputTokens: 10,
        });
        await db.aiProviderConfig.update({
          where: { id },
          data: { lastStatus: "OK", lastError: null, lastCheckedAt: new Date() },
        });
        return apiJson({ message: "Conexión verificada." });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const lower = message.toLowerCase();
        await db.aiProviderConfig.update({
          where: { id },
          data: {
            lastStatus:
              lower.includes("quota") || lower.includes("insufficient") || lower.includes("billing")
                ? "QUOTA_EXHAUSTED"
                : lower.includes("401") || lower.includes("api key")
                  ? "INVALID_KEY"
                  : "ERROR",
            lastError: message.slice(0, 500),
            lastCheckedAt: new Date(),
          },
        });
        throw ApiError.badRequest("La prueba falló. Revisa el estado del proveedor.");
      }
    }

    if (action === "sync-models") {
      const configId = trimmed(body.configId);
      if (!configId) throw ApiError.badRequest("Proveedor inválido.");
      const config = await db.aiProviderConfig.findUnique({
        where: { id: configId },
        select: { id: true },
      });
      if (!config) throw ApiError.notFound("El proveedor ya no existe.");
      try {
        await syncProviderCatalog(configId);
      } catch {
        throw ApiError.badRequest("No pudimos actualizar el listado de modelos.");
      }
      return apiJson({ message: "Listado de modelos actualizado." });
    }

    throw ApiError.badRequest("Acción no válida.");
  });
}
