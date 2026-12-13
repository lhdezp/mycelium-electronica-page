import "server-only";
import { generateImage, generateText } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { AiProvider } from "@prisma/client";
import { db } from "@/lib/db";
import {
  readApiKey,
  resolveImageProvider,
  resolveProvider,
  recordProviderError,
  recordProviderSuccess,
  recordUsage,
} from "@/lib/ai/provider";
import { generateAgnesImage } from "@/lib/ai/agnes";
import { cleanImagePrompt, fallbackImagePrompt } from "@/lib/ai/image-prompt";

export type GeneratedImage = { buffer: Buffer; mime: string };

const REFERENCE_MAX_BYTES = 20 * 1024 * 1024;
const REFERENCE_TIMEOUT_MS = 15_000;

export async function refineImagePrompt(input: {
  previousPrompt: string;
  instruction: string;
  businessName?: string;
}): Promise<{ prompt: string; refined: boolean }> {
  const fallback = fallbackImagePrompt(input.previousPrompt, input.instruction);
  const provider = await resolveProvider().catch(() => null);
  if (!provider) return { prompt: fallback, refined: false };

  try {
    const result = await generateText({
      model: provider.model,
      system: [
        `Eres director de arte de ${input.businessName ?? "el negocio"}.`,
        "Recibes el prompt de una imagen generada y un ajuste pedido por el equipo.",
        "Devuelve SOLO el prompt completo y autosuficiente para volver a generar la imagen, integrando el ajuste.",
        "Mantén el idioma original, el estilo y todos los elementos que no se pidió cambiar.",
        "No expliques nada, no uses comillas, markdown ni numeración. Máximo 120 palabras.",
      ].join("\n"),
      prompt: `Prompt actual:\n${input.previousPrompt}\n\nAjuste pedido:\n${input.instruction}`,
      temperature: 0.3,
      maxOutputTokens: 400,
    });

    await recordUsage({
      provider: provider.provider,
      model: provider.modelId,
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
    });

    const prompt = cleanImagePrompt(result.text);
    if (prompt.length < 8) return { prompt: fallback, refined: false };
    return { prompt, refined: true };
  } catch (error) {
    await recordProviderError(provider.configId, error);
    return { prompt: fallback, refined: false };
  }
}

export async function fetchImageAsReference(
  url: string,
): Promise<{ buffer: Buffer; mime: string } | null> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  // Only reuse assets that we uploaded to Cloudinary.
  if (parsed.protocol !== "https:" || !parsed.hostname.endsWith("cloudinary.com")) {
    return null;
  }

  try {
    const response = await fetch(parsed, {
      signal: AbortSignal.timeout(REFERENCE_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) return null;

    const length = Number(response.headers.get("content-length") ?? 0);
    if (length > REFERENCE_MAX_BYTES) return null;

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength === 0 || buffer.byteLength > REFERENCE_MAX_BYTES) return null;

    const mime = response.headers.get("content-type")?.split(";")[0]?.trim() || "image/png";
    return { buffer, mime };
  } catch {
    return null;
  }
}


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
