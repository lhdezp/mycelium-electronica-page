import "server-only";
import type { AiProvider, AiModelCapability } from "@prisma/client";
import { providerModelsEndpoint } from "@/lib/ai/base-url";
import { AGNES_BASE_URL } from "@/lib/ai/agnes";

export type ListedModel = {
  modelId: string;
  label?: string;
  pricing?: Record<string, unknown>;
};

type ListingResult = { models: ListedModel[] };

async function getJson(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) {
    throw new Error(`El proveedor respondió ${response.status} al listar modelos.`);
  }
  return response.json();
}

async function listOpenRouter(capability: AiModelCapability): Promise<ListingResult> {
  // El endpoint ya devuelve solo modelos de salida de texto por defecto; con
  // `output_modalities=image` devuelve los que generan imagen.
  const query = capability === "IMAGE" ? "?output_modalities=image" : "";
  const data = (await getJson(`https://openrouter.ai/api/v1/models${query}`)) as {
    data?: Array<{ id: string; name?: string; pricing?: Record<string, unknown> }>;
  };

  const models = (data.data ?? []).map((entry) => ({
    modelId: entry.id,
    label: entry.name,
    pricing: entry.pricing,
  }));

  return { models };
}

const OPENAI_NON_TEXT_PREFIXES = [
  "gpt-image",
  "dall-e",
  "text-embedding",
  "ada-",
  "whisper",
  "tts-",
  "gpt-4o-audio",
  "moderation",
  "davinci",
  "curie",
  "babbage",
  "text-davinci",
];

// Los proveedores compatibles nombran libremente sus modelos de imagen
// (`...-image-v2`, `imagen-4`, etc.). Para la familia OpenAI aceptamos
// cualquier id que mencione "imag" y mantenemos los prefijos históricos que no
// la mencionan.
const IMAGE_MODEL_PATTERN = /imag/i;
const IMAGE_MODEL_PREFIXES = ["dall-e"];

function isImageModelId(modelId: string): boolean {
  return (
    IMAGE_MODEL_PATTERN.test(modelId) ||
    IMAGE_MODEL_PREFIXES.some((prefix) => modelId.startsWith(prefix))
  );
}

async function listOpenAi(
  apiKey: string,
  capability: AiModelCapability,
  baseUrl?: string | null,
): Promise<ListingResult> {
  const endpoint = providerModelsEndpoint(baseUrl ?? "https://api.openai.com/v1");
  const data = (await getJson(endpoint, {
    headers: { Authorization: `Bearer ${apiKey}` },
  })) as { data?: Array<{ id: string }>; };

  const ids = (data.data ?? []).map((entry) => entry.id);

  const isNonText = (id: string) => OPENAI_NON_TEXT_PREFIXES.some((prefix) => id.startsWith(prefix));

  const models = ids
    .filter((id) => (capability === "IMAGE" ? isImageModelId(id) : !isImageModelId(id) && !isNonText(id)))
    .sort()
    .map((id) => ({ modelId: id, label: id }));

  return { models };
}

async function listGoogle(apiKey: string, capability: AiModelCapability): Promise<ListingResult> {
  const data = (await getJson(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
  )) as {
    models?: Array<{
      name?: string;
      baseModelId?: string;
      displayName?: string;
      supportedGenerationMethods?: string[];
    }>;
  };

  const isImageModel = (id: string) => id.startsWith("imagen") || id.includes("-image");

  const models = (data.models ?? [])
    .map((entry): ListedModel | null => {
      const modelId = entry.baseModelId ?? entry.name?.replace(/^models\//, "");
      if (!modelId) return null;
      const methods = entry.supportedGenerationMethods ?? [];
      const isText = methods.includes("generateContent") && !isImageModel(modelId);
      const isImage = isImageModel(modelId);
      if (capability === "IMAGE" ? !isImage : !isText) return null;
      return { modelId, label: entry.displayName ?? modelId };
    })
    .filter((entry): entry is ListedModel => entry !== null)
    .sort((a, b) => a.modelId.localeCompare(b.modelId));

  return { models };
}

async function listAgnes(
  apiKey: string,
  capability: AiModelCapability,
): Promise<ListingResult> {
  const data = (await getJson(`${AGNES_BASE_URL}/models`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  })) as {
    data?: Array<{ id?: string; name?: string; pricing?: Record<string, unknown> }>;
    models?: Array<{ id?: string; name?: string; pricing?: Record<string, unknown> }>;
  };

  const isImage = (id: string) => /image/i.test(id);
  const isUnsupported = (id: string) => /video|audio|embed/i.test(id);

  const entries = data.data ?? data.models ?? [];

  const models = entries
    .map((entry): ListedModel | null => {
      const modelId = entry.id ?? entry.name;
      if (!modelId) return null;
      if (capability === "IMAGE" ? !isImage(modelId) : isImage(modelId) || isUnsupported(modelId)) {
        return null;
      }
      return { modelId, label: entry.name ?? modelId, pricing: entry.pricing };
    })
    .filter((entry): entry is ListedModel => entry !== null)
    .sort((a, b) => a.modelId.localeCompare(b.modelId));

  return { models };
}

export async function listProviderModels(
  provider: AiProvider,
  apiKey: string,
  capability: AiModelCapability,
  baseUrl?: string | null,
): Promise<ListedModel[]> {
  const result: ListingResult =
    provider === "OPENROUTER"
      ? await listOpenRouter(capability)
      : provider === "OPENAI"
        ? await listOpenAi(apiKey, capability, baseUrl)
        : provider === "AGNES"
          ? await listAgnes(apiKey, capability)
          : await listGoogle(apiKey, capability);
  return result.models;
}
