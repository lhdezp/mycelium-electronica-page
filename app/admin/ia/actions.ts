"use server";

import { revalidatePath } from "next/cache";
import { generateText } from "ai";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { encryptSecret, hasEncryptionKey } from "@/lib/ai/crypto";
import { buildModelForTest, readApiKey } from "@/lib/ai/provider";

const PROVIDERS = ["OPENAI", "OPENROUTER", "GOOGLE"] as const;

export async function saveProviderAction(formData: FormData) {
  await requirePermission("AI_CONFIG_MANAGE");

  const id = String(formData.get("id") ?? "").trim();
  const provider = String(formData.get("provider") ?? "OPENAI") as
    | "OPENAI"
    | "OPENROUTER"
    | "GOOGLE";
  if (!PROVIDERS.includes(provider)) return;

  const label = String(formData.get("label") ?? "").trim() || provider;
  const model = String(formData.get("model") ?? "").trim();
  const apiKey = String(formData.get("apiKey") ?? "").trim();
  const isEnabled = formData.get("isEnabled") === "on";
  const isDefault = formData.get("isDefault") === "on";
  const temperature = Math.min(2, Math.max(0, Number(formData.get("temperature") ?? 0.4)));
  const maxOutputTokens = Math.max(100, Math.min(8000, Number(formData.get("maxOutputTokens") ?? 1200)));
  const monthlyBudgetCents = Math.max(0, Number(formData.get("monthlyBudgetCents") ?? 0));

  if (!model) return;

  let secret: { cipher: string; iv: string; tag: string } | null = null;
  if (apiKey) {
    if (!hasEncryptionKey()) {
      throw new Error("Configurá ENCRYPTION_KEY antes de guardar claves de IA.");
    }
    secret = encryptSecret(apiKey);
  }

  const data = {
    provider,
    label,
    model,
    isEnabled,
    isDefault,
    temperature,
    maxOutputTokens,
    monthlyBudgetCents,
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

  if (isDefault) {
    await db.aiProviderConfig.updateMany({ data: { isDefault: false } });
  }

  if (id) {
    await db.aiProviderConfig.update({ where: { id }, data });
  } else {
    await db.aiProviderConfig.create({ data });
  }

  revalidatePath("/admin/ia");
  revalidatePath("/api/chat/status");
}

export async function toggleProviderAction(formData: FormData) {
  await requirePermission("AI_CONFIG_MANAGE");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const config = await db.aiProviderConfig.findUnique({ where: { id } });
  if (!config) return;
  await db.aiProviderConfig.update({
    where: { id },
    data: { isEnabled: !config.isEnabled },
  });
  revalidatePath("/admin/ia");
}

export async function deleteProviderAction(formData: FormData) {
  await requirePermission("AI_CONFIG_MANAGE");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await db.aiProviderConfig.delete({ where: { id } });
  revalidatePath("/admin/ia");
}

export async function testProviderAction(formData: FormData) {
  await requirePermission("AI_CONFIG_MANAGE");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const config = await db.aiProviderConfig.findUnique({ where: { id } });
  if (!config) return;

  const apiKey = readApiKey(config);
  if (!apiKey) {
    await db.aiProviderConfig.update({
      where: { id },
      data: { lastStatus: "INVALID_KEY", lastError: "Sin clave configurada.", lastCheckedAt: new Date() },
    });
    revalidatePath("/admin/ia");
    return;
  }

  try {
    await generateText({
      model: buildModelForTest(config.provider, apiKey, config.model),
      prompt: "Respondé únicamente con la palabra OK.",
      maxOutputTokens: 10,
    });
    await db.aiProviderConfig.update({
      where: { id },
      data: { lastStatus: "OK", lastError: null, lastCheckedAt: new Date() },
    });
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
  }

  revalidatePath("/admin/ia");
}
