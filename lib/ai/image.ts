import "server-only";
import { generateImage } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { db } from "@/lib/db";
import { readApiKey } from "@/lib/ai/provider";

const IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-1";

async function openAiKey() {
  const config = await db.aiProviderConfig.findFirst({
    where: { provider: "OPENAI", isEnabled: true },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
  if (config) {
    const key = readApiKey(config);
    if (key) return key;
  }
  return process.env.OPENAI_API_KEY ?? null;
}

export type GeneratedImage = { buffer: Buffer; mime: string };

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
}): Promise<GeneratedImage> {
  const apiKey = await openAiKey();
  if (!apiKey) {
    throw new Error("La generación de imágenes requiere una clave de OpenAI configurada.");
  }

  if (input.reference) {
    const form = new FormData();
    form.set("model", IMAGE_MODEL);
    form.set("prompt", input.prompt);
    form.set("size", "1024x1024");
    form.set(
      "image",
      new Blob([new Uint8Array(input.reference.buffer)], { type: input.reference.mime }),
      "reference.png",
    );

    const response = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`OpenAI rechazó la imagen (${response.status}). ${detail.slice(0, 200)}`);
    }

    const data = (await response.json()) as { data?: { b64_json?: string; url?: string }[] };
    const entry = data.data?.[0];
    if (entry?.b64_json) {
      return { buffer: Buffer.from(entry.b64_json, "base64"), mime: "image/png" };
    }
    if (entry?.url) {
      const imageResponse = await fetch(entry.url);
      const arrayBuffer = await imageResponse.arrayBuffer();
      return { buffer: Buffer.from(arrayBuffer), mime: "image/png" };
    }
    throw new Error("OpenAI no devolvió una imagen.");
  }

  const openai = createOpenAI({ apiKey });
  const result = await generateImage({
    model: openai.image(IMAGE_MODEL),
    prompt: input.prompt,
    size: "1024x1024",
  });

  const raw = result.image;
  if (raw?.uint8Array) {
    return { buffer: Buffer.from(raw.uint8Array), mime: raw.mediaType ?? "image/png" };
  }
  const base64 = raw?.base64 ? normalizeBase64(raw.base64) : "";
  if (!base64) {
    throw new Error("El proveedor no devolvió una imagen utilizable.");
  }
  return { buffer: Buffer.from(base64, "base64"), mime: raw.mediaType ?? "image/png" };
}
