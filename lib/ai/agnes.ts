import "server-only";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

// Agnes AI expone una API compatible con OpenAI. El texto usa Chat
// Completions; las imágenes tienen un formato propio para la referencia.
export const AGNES_BASE_URL = "https://apihub.agnes-ai.com/v1";

export function createAgnesChatModel(apiKey: string, modelId: string): LanguageModel {
  const client = createOpenAI({ apiKey, baseURL: AGNES_BASE_URL });
  return client.chat(modelId);
}

export type AgnesGeneratedImage = { buffer: Buffer; mime: string };

type AgnesImageResponse = {
  data?: Array<{
    b64_json?: string | null;
    url?: string | null;
  }>;
};

const IMAGE_TIMEOUT_MS = 60_000;
const DEFAULT_IMAGE_SIZE = "1024x1024";

function decodeBase64(value: string) {
  const base64 = value.includes(",") ? value.split(",")[1] ?? "" : value;
  return Buffer.from(base64, "base64");
}

export async function generateAgnesImage(input: {
  apiKey: string;
  modelId: string;
  prompt: string;
  reference?: { buffer: Buffer; mime: string } | null;
}): Promise<AgnesGeneratedImage> {
  const body: Record<string, unknown> = {
    model: input.modelId,
    prompt: input.prompt,
    size: DEFAULT_IMAGE_SIZE,
  };

  if (input.reference) {
    body.extra_body = {
      image: [
        `data:${input.reference.mime};base64,${input.reference.buffer.toString("base64")}`,
      ],
      response_format: "b64_json",
    };
  } else {
    body.return_base64 = true;
  }

  const response = await fetch(`${AGNES_BASE_URL}/images/generations`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Agnes respondió ${response.status} al generar la imagen.${detail ? ` ${detail.slice(0, 300)}` : ""}`,
    );
  }

  const payload = (await response.json()) as AgnesImageResponse;
  const first = payload.data?.[0];
  if (!first) {
    throw new Error("Agnes no devolvió una imagen utilizable.");
  }

  if (first.b64_json) {
    return { buffer: decodeBase64(first.b64_json), mime: "image/png" };
  }

  if (first.url) {
    const imageResponse = await fetch(first.url, {
      signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
    });
    if (!imageResponse.ok) {
      throw new Error(`No pudimos descargar la imagen generada (${imageResponse.status}).`);
    }
    return {
      buffer: Buffer.from(await imageResponse.arrayBuffer()),
      mime: imageResponse.headers.get("content-type")?.split(";")[0] || "image/png",
    };
  }

  throw new Error("Agnes no devolvió una imagen utilizable.");
}
