import "server-only";
import { createOpenAI } from "@ai-sdk/openai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { LanguageModel } from "ai";
import type { AiProvider, AiProviderConfig } from "@prisma/client";
import { db } from "@/lib/db";
import { decryptSecret } from "@/lib/ai/crypto";

export type ResolvedProvider = {
  configId: string | null;
  provider: AiProvider;
  label: string;
  model: LanguageModel;
  modelId: string;
  temperature: number;
  maxOutputTokens: number;
  monthlyBudgetCents: number;
};

const ENV_KEYS: Record<AiProvider, string | undefined> = {
  OPENAI: process.env.OPENAI_API_KEY,
  OPENROUTER: process.env.OPENROUTER_API_KEY,
  GOOGLE: process.env.GOOGLE_GENERATIVE_AI_API_KEY,
};

const ENV_MODELS: Record<AiProvider, string> = {
  OPENAI: process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
  OPENROUTER: process.env.OPENROUTER_MODEL ?? "openai/gpt-4.1-mini",
  GOOGLE: process.env.GOOGLE_MODEL ?? "gemini-2.5-flash",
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
): LanguageModel {
  return buildModel(provider, apiKey, modelId);
}

function buildModel(provider: AiProvider, apiKey: string, modelId: string): LanguageModel {
  switch (provider) {
    case "OPENAI": {
      const client = createOpenAI({ apiKey });
      return client(modelId);
    }
    case "OPENROUTER": {
      const client = createOpenRouter({ apiKey });
      return client(modelId);
    }
    case "GOOGLE": {
      const client = createGoogleGenerativeAI({ apiKey });
      return client(modelId);
    }
  }
}

export async function resolveProvider(): Promise<ResolvedProvider | null> {
  const configs = await db.aiProviderConfig.findMany({
    where: { isEnabled: true },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });

  for (const config of configs) {
    if (config.lastStatus === "INVALID_KEY" || config.lastStatus === "DISABLED") continue;
    const apiKey = readApiKey(config);
    if (!apiKey) continue;
    return {
      configId: config.id,
      provider: config.provider,
      label: config.label,
      model: buildModel(config.provider, apiKey, config.model),
      modelId: config.model,
      temperature: config.temperature,
      maxOutputTokens: config.maxOutputTokens,
      monthlyBudgetCents: config.monthlyBudgetCents,
    };
  }

  for (const provider of ["OPENAI", "OPENROUTER", "GOOGLE"] as AiProvider[]) {
    const apiKey = ENV_KEYS[provider];
    if (!apiKey) continue;
    return {
      configId: null,
      provider,
      label: `Entorno ${provider}`,
      model: buildModel(provider, apiKey, ENV_MODELS[provider]),
      modelId: ENV_MODELS[provider],
      temperature: 0.4,
      maxOutputTokens: 1200,
      monthlyBudgetCents: 0,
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
