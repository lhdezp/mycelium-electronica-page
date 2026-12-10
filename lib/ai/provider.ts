import "server-only";
import { createOpenAI } from "@ai-sdk/openai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { LanguageModel } from "ai";
import type { AiProvider, AiProviderConfig, AiModelCapability } from "@prisma/client";
import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/ai/crypto";
import { createAgnesChatModel } from "@/lib/ai/agnes";

export type ResolvedProvider = {
  configId: string;
  provider: AiProvider;
  label: string;
  model: LanguageModel;
  modelId: string;
  capability: AiModelCapability;
  temperature: number;
  maxOutputTokens: number;
  monthlyBudget: number;
};

export function readApiKey(config: Pick<AiProviderConfig, "apiKeyCipher" | "apiKeyIv" | "apiKeyTag">) {
  if (!config.apiKeyCipher || !config.apiKeyIv || !config.apiKeyTag) return null;
  try {
    return decryptSecret({
      cipher: config.apiKeyCipher,
      iv: config.apiKeyIv,
      tag: config.apiKeyTag,
    });
  } catch {
    return null;
  }
}

export function buildModelForTest(
  provider: AiProvider,
  apiKey: string,
  modelId: string,
  baseUrl?: string | null,
): LanguageModel {
  return buildModel(provider, apiKey, modelId, baseUrl);
}

function buildModel(
  provider: AiProvider,
  apiKey: string,
  modelId: string,
  baseUrl?: string | null,
): LanguageModel {
  switch (provider) {
    case "OPENAI": {
      const client = createOpenAI({ apiKey, ...(baseUrl ? { baseURL: baseUrl } : {}) });
      // La API por defecto del provider OpenAI usa la Responses API. Los
      // proveedores compatibles casi siempre exponen solo Chat Completions,
      // así que con URL custom elegimos esa vía.
      return baseUrl ? client.chat(modelId) : client(modelId);
    }
    case "OPENROUTER": {
      const client = createOpenRouter({ apiKey });
      return client(modelId);
    }
    case "GOOGLE": {
      const client = createGoogleGenerativeAI({ apiKey });
      return client(modelId);
    }
    case "AGNES": {
      return createAgnesChatModel(apiKey, modelId);
    }
  }
}

export async function resolveProvider(
  capability: AiModelCapability = "TEXT",
): Promise<ResolvedProvider | null> {
  const configs = await db.aiProviderConfig.findMany({
    where: { isEnabled: true },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    include: {
      models: {
        where: { capability },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      },
    },
  });

  for (const config of configs) {
    if (config.lastStatus === "INVALID_KEY" || config.lastStatus === "DISABLED") continue;
    const apiKey = readApiKey(config);
    if (!apiKey) continue;
    const chosen = config.models[0];
    if (!chosen) continue;

    return {
      configId: config.id,
      provider: config.provider,
      label: config.label,
      model: buildModel(config.provider, apiKey, chosen.modelId, config.baseUrl),
      modelId: chosen.modelId,
      capability,
      temperature: config.temperature,
      maxOutputTokens: config.maxOutputTokens,
      monthlyBudget: Number(config.monthlyBudget),
    };
  }

  return null;
}

export type ResolvedImageProvider = {
  configId: string;
  provider: AiProvider;
  label: string;
  modelId: string;
};

export async function resolveAgentProvider(
  configId?: string,
  modelId?: string,
): Promise<ResolvedProvider | null> {
  const where = configId ? { id: configId, isEnabled: true } : { isEnabled: true };
  const configs = await db.aiProviderConfig.findMany({
    where,
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    include: {
      models: {
        where: { capability: "TEXT" },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      },
    },
  });

  for (const config of configs) {
    if (config.lastStatus === "INVALID_KEY" || config.lastStatus === "DISABLED") continue;
    const apiKey = readApiKey(config);
    if (!apiKey) continue;
    const chosen = modelId ? config.models.find((m) => m.modelId === modelId) : config.models[0];
    if (!chosen) continue;

    return {
      configId: config.id,
      provider: config.provider,
      label: config.label,
      model: buildModel(config.provider, apiKey, chosen.modelId, config.baseUrl),
      modelId: chosen.modelId,
      capability: "TEXT",
      temperature: config.temperature,
      maxOutputTokens: config.maxOutputTokens,
      monthlyBudget: Number(config.monthlyBudget),
    };
  }

  return null;
}

export async function resolveImageProvider(
  configId?: string,
  modelId?: string,
): Promise<ResolvedImageProvider | null> {
  const where = configId ? { id: configId, isEnabled: true } : { isEnabled: true };
  const configs = await db.aiProviderConfig.findMany({
    where,
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    include: {
      models: {
        where: { capability: "IMAGE" },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      },
    },
  });

  for (const config of configs) {
    const apiKey = readApiKey(config);
    if (!apiKey) continue;
    const chosen = modelId ? config.models.find((m) => m.modelId === modelId) : config.models[0];
    if (!chosen) continue;

    return {
      configId: config.id,
      provider: config.provider,
      label: config.label,
      modelId: chosen.modelId,
    };
  }

  return null;
}

export async function recordProviderError(configId: string | null, error: unknown) {
  if (!configId) return;
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  const status =
    lower.includes("quota") || lower.includes("insufficient") || lower.includes("billing")
      ? "QUOTA_EXHAUSTED"
      : lower.includes("api key") || lower.includes("unauthorized") || lower.includes("401")
        ? "INVALID_KEY"
        : "ERROR";

  await db.aiProviderConfig
    .update({
      where: { id: configId },
      data: { lastStatus: status, lastError: message.slice(0, 500), lastCheckedAt: new Date() },
    })
    .catch(() => undefined);
}

export async function recordProviderSuccess(configId: string | null) {
  if (!configId) return;
  await db.aiProviderConfig
    .update({
      where: { id: configId },
      data: { lastStatus: "OK", lastError: null, lastCheckedAt: new Date() },
    })
    .catch(() => undefined);
}

export async function recordUsage(input: {
  provider: AiProvider;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
}) {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);

  await db.aiUsage
    .upsert({
      where: {
        provider_model_date: {
          provider: input.provider,
          model: input.model,
          date,
        },
      },
      update: {
        requests: { increment: 1 },
        inputTokens: { increment: input.inputTokens ?? 0 },
        outputTokens: { increment: input.outputTokens ?? 0 },
      },
      create: {
        provider: input.provider,
        model: input.model,
        date,
        requests: 1,
        inputTokens: input.inputTokens ?? 0,
        outputTokens: input.outputTokens ?? 0,
      },
    })
    .catch(() => undefined);
}
