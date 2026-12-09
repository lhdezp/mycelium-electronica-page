import "server-only";
import { generateImage } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { AiProvider } from "@prisma/client";
import { db } from "@/lib/db";
import { readApiKey, resolveImageProvider, recordProviderError, recordProviderSuccess } from "@/lib/ai/provider";
import { generateAgnesImage } from "@/lib/ai/agnes";

export type GeneratedImage = { buffer: Buffer; mime: string };

function buildImageModel(provider: AiProvider, apiKey: string, modelId: string, baseUrl?: string | null) {
  switch (provider) {
    case "OPENAI": {
      const client = createOpenAI({ apiKey, ...(baseUrl ? { baseURL: baseUrl } : {}) });
      return client.image(modelId);
    }
    case "GOOGLE": {
      const client = createGoogleGenerativeAI({ apiKey });
      return client.image(modelId);
    }
    case "OPENROUTER": {
      const client = createOpenRouter({ apiKey });
      return client.imageModel(modelId);
    }
    case "AGNES":
      throw new Error("Agnes AI usa su propio cliente de imágenes.");
  }
}

function normalizeBase64(value: string) {
  if (value.startsWith("data:")) {
    const [, base64] = value.split(",");
    return base64 ?? "";
  }
  return value;
}

export async function generatePromoImage(input: {
  prompt: string;
  reference?: { buffer: Buffer; mime: string } | null;
  configId?: string | null;
  modelId?: string | null;
}): Promise<GeneratedImage> {
  const resolved = await resolveImageProvider(input.configId ?? undefined, input.modelId ?? undefined);
  if (!resolved) {
    throw new Error(
      "No hay un proveedor de imágenes disponible. Configura un modelo de imagen en Proveedores de IA.",
    );
  }

  const config = await db.aiProviderConfig.findUnique({ where: { id: resolved.configId } });
  const apiKey = config ? readApiKey(config) : null;
  if (!apiKey) {
    throw new Error("El proveedor de imágenes no tiene una clave configurada.");
  }

  try {
    if (resolved.provider === "AGNES") {
      const image = await generateAgnesImage({
        apiKey,
        modelId: resolved.modelId,
        prompt: input.prompt,
        reference: input.reference,
      });
      await recordProviderSuccess(resolved.configId);
      return image;
    }

    const model = buildImageModel(resolved.provider, apiKey, resolved.modelId, config?.baseUrl);

    const prompt = input.reference
      ? {
          text: input.prompt,
          images: [new Uint8Array(input.reference.buffer)],
        }
      : input.prompt;

    const result = await generateImage({ model, prompt });
    await recordProviderSuccess(resolved.configId);

    const raw = result.image;
    if (raw?.uint8Array) {
      return { buffer: Buffer.from(raw.uint8Array), mime: raw.mediaType ?? "image/png" };
    }
    const base64 = raw?.base64 ? normalizeBase64(raw.base64) : "";
    if (!base64) {
      throw new Error("El proveedor no devolvió una imagen utilizable.");
    }
    return { buffer: Buffer.from(base64, "base64"), mime: raw.mediaType ?? "image/png" };
  } catch (error) {
    await recordProviderError(resolved.configId, error);
    throw error;
  }
}
