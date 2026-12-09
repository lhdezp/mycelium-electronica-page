"use server";

import { revalidatePath } from "next/cache";
import { generateText } from "ai";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { encryptSecret, hasEncryptionKey } from "@/lib/ai/crypto";
import { buildModelForTest, readApiKey } from "@/lib/ai/provider";
import { normalizeBaseUrl } from "@/lib/ai/base-url";
import { syncProviderCatalog } from "@/lib/ai/model-sync";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import type { AiProvider, AiModelCapability } from "@prisma/client";

const PROVIDERS = ["OPENAI", "OPENROUTER", "GOOGLE", "AGNES"] as const;
const CAPABILITIES = ["TEXT", "IMAGE"] as const;

function readProvider(formData: FormData): AiProvider {
  const provider = String(formData.get("provider") ?? "OPENAI");
  if ((PROVIDERS as readonly string[]).includes(provider)) return provider as AiProvider;
  return "OPENAI";
}

function readCapability(formData: FormData, fallback: AiModelCapability = "TEXT"): AiModelCapability {
  const capability = String(formData.get("capability") ?? fallback);
  if ((CAPABILITIES as readonly string[]).includes(capability)) return capability as AiModelCapability;
  return fallback;
}

export async function saveProviderAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("AI_CONFIG_MANAGE");

  const id = String(formData.get("id") ?? "").trim();
  const provider = readProvider(formData);
  const label = String(formData.get("label") ?? "").trim() || provider;
  const apiKey = String(formData.get("apiKey") ?? "").trim();
  // La URL base solo aplica a proveedores compatibles con la API de OpenAI.
  const baseUrl = provider === "OPENAI" ? normalizeBaseUrl(String(formData.get("baseUrl") ?? "")) : null;
  const isEnabled = formData.get("isEnabled") === "on";
  const isDefault = formData.get("isDefault") === "on";
  const temperature = Math.min(2, Math.max(0, Number(formData.get("temperature") ?? 0.4)));
  const maxOutputTokens = Math.max(100, Math.min(8000, Number(formData.get("maxOutputTokens") ?? 1200)));
  const monthlyBudget = Math.max(0, Number(formData.get("monthlyBudget") ?? 0));

  const initialCapability = readCapability(formData);
  const initialModelId = String(formData.get("initialModelId") ?? "").trim();

  let secret: { cipher: string; iv: string; tag: string } | null = null;
  if (apiKey) {
    if (!hasEncryptionKey()) {
      return fail("Configura ENCRYPTION_KEY antes de guardar claves de IA.");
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

  let configId = id;

  const previous = id
    ? await db.aiProviderConfig.findUnique({ where: { id }, select: { baseUrl: true } })
    : null;

  if (isDefault) {
    await db.aiProviderConfig.updateMany({
      where: { NOT: { id } },
      data: { isDefault: false },
    });
  }

  if (id) {
    await db.aiProviderConfig.update({ where: { id }, data });
  } else {
    const created = await db.aiProviderConfig.create({ data });
    configId = created.id;
  }

  // Modelo inicial opcional para no dejar el proveedor sin un modelo de texto.
  if (configId && initialModelId) {
    await db.aiModel.upsert({
      where: {
        configId_capability_modelId: { configId, capability: initialCapability, modelId: initialModelId },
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

  // Auto-listado: al crear el proveedor, al setear/cambiar su clave o al mover
  // la URL base, sincronizamos el catálogo de modelos. No en cada edición de
  // parámetros.
  const shouldSync = !id || apiKey.length > 0 || (previous?.baseUrl ?? null) !== baseUrl;
  if (configId && shouldSync) {
    try {
      await syncProviderCatalog(configId);
    } catch {
      // Best-effort: no bloqueamos el guardado si el listado falla (sin clave, API caído, etc.).
    }
  }

  revalidatePath("/admin/ia");
  return ok(id ? "Proveedor actualizado." : "Proveedor creado.");
}

export async function saveModelAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("AI_CONFIG_MANAGE");

  const configId = String(formData.get("configId") ?? "").trim();
  const capability = readCapability(formData);
  const modelId = String(formData.get("modelId") ?? "").trim();
  const isDefault = formData.get("isDefault") === "on";
  const label = String(formData.get("modelLabel") ?? "").trim() || null;

  if (!configId || !modelId) return fail("Faltan datos del modelo.");

  const config = await db.aiProviderConfig.findUnique({ where: { id: configId } });
  if (!config) return fail("El proveedor ya no existe.");

  if (isDefault) {
    await db.aiModel.updateMany({ where: { configId, capability }, data: { isDefault: false } });
  }

  await db.aiModel.upsert({
    where: { configId_capability_modelId: { configId, capability, modelId } },
    update: { isDefault, label },
    create: { configId, capability, modelId, isDefault, label },
  });

  revalidatePath("/admin/ia");
  return ok("Modelo guardado.");
}

export async function setModelDefaultAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("AI_CONFIG_MANAGE");

  const configId = String(formData.get("configId") ?? "").trim();
  const capability = readCapability(formData);
  const modelId = String(formData.get("modelId") ?? "").trim();
  if (!configId || !modelId) return fail("Faltan datos del modelo.");

  await db.aiModel.updateMany({
    where: { configId, capability, NOT: { modelId } },
    data: { isDefault: false },
  });
  await db.aiModel.updateMany({
    where: { configId, capability, modelId },
    data: { isDefault: true },
  });

  revalidatePath("/admin/ia");
  return ok("Modelo predeterminado actualizado.");
}

export async function removeModelAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("AI_CONFIG_MANAGE");

  const id = String(formData.get("id") ?? "").trim();
  const configId = String(formData.get("configId") ?? "").trim();
  if (!id || !configId) return fail("Modelo inválido.");

  await db.aiModel.deleteMany({ where: { id, configId } });

  revalidatePath("/admin/ia");
  return ok("Modelo quitado.");
}

export async function toggleProviderAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("AI_CONFIG_MANAGE");
  const id = String(formData.get("id") ?? "");
  if (!id) return fail("Proveedor inválido.");
  const config = await db.aiProviderConfig.findUnique({ where: { id } });
  if (!config) return fail("El proveedor ya no existe.");
  await db.aiProviderConfig.update({
    where: { id },
    data: {
      isEnabled: !config.isEnabled,
      lastStatus: !config.isEnabled ? "UNKNOWN" : "DISABLED",
    },
  });
  revalidatePath("/admin/ia");
  return ok(config.isEnabled ? "Proveedor deshabilitado." : "Proveedor habilitado.");
}

export async function deleteProviderAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("AI_CONFIG_MANAGE");
  const id = String(formData.get("id") ?? "");
  if (!id) return fail("Proveedor inválido.");
  await db.aiProviderConfig.delete({ where: { id } });
  revalidatePath("/admin/ia");
  return ok("Proveedor eliminado.");
}

export async function testProviderAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("AI_CONFIG_MANAGE");
  const id = String(formData.get("id") ?? "");
  if (!id) return fail("Proveedor inválido.");

  const config = await db.aiProviderConfig.findUnique({
    where: { id },
    include: {
      models: {
        where: { capability: "TEXT" },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      },
    },
  });
  if (!config) return fail("El proveedor ya no existe.");

  const apiKey = readApiKey(config);
  if (!apiKey) {
    await db.aiProviderConfig.update({
      where: { id },
      data: { lastStatus: "INVALID_KEY", lastError: "Sin clave configurada.", lastCheckedAt: new Date() },
    });
    revalidatePath("/admin/ia");
    return fail("Sin clave configurada.");
  }

  const model = config.models[0];
  if (!model) {
    await db.aiProviderConfig.update({
      where: { id },
      data: { lastStatus: "UNKNOWN", lastError: "Sin modelo de texto para probar.", lastCheckedAt: new Date() },
    });
    revalidatePath("/admin/ia");
    return fail("Sin modelo de texto para probar.");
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
    revalidatePath("/admin/ia");
    return ok("Conexión verificada.");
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
    revalidatePath("/admin/ia");
    return fail("La prueba falló. Revisa el estado del proveedor.");
  }
}

export async function updateProviderModelsAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("AI_CONFIG_MANAGE");
  const configId = String(formData.get("configId") ?? "").trim();
  if (!configId) return fail("Proveedor inválido.");

  try {
    await syncProviderCatalog(configId);
  } catch {
    // Sin clave o sin acceso al proveedor: se deja el catálogo tal como está.
    revalidatePath("/admin/ia");
    return fail("No pudimos actualizar el listado de modelos.");
  }

  revalidatePath("/admin/ia");
  return ok("Listado de modelos actualizado.");
}

export async function pinModelAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("AI_CONFIG_MANAGE");

  const configId = String(formData.get("configId") ?? "").trim();
  const capability = readCapability(formData);
  const modelId = String(formData.get("modelId") ?? "").trim();
  const enabled = formData.get("enabled") === "on";
  if (!configId || !modelId) return fail("Faltan datos del modelo.");

  const config = await db.aiProviderConfig.findUnique({ where: { id: configId } });
  if (!config) return fail("El proveedor ya no existe.");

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

  revalidatePath("/admin/ia");
  return ok(enabled ? "Modelo habilitado." : "Modelo deshabilitado.");
}
