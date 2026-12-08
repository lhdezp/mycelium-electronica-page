import type { AiProvider, AiModelCapability } from "@prisma/client";

export type ModelRef = { id: string; label?: string };

// Catálogo curado de modelos conocidos por proveedor y capacidad.
// Es una atajo: el campo de modelo acepta cualquier ID válido por free-form,
// así que si tu cuenta habilita un modelo que no está acá, escribile directamente.
const CATALOG: Record<AiProvider, Record<AiModelCapability, ModelRef[]>> = {
  OPENAI: {
    TEXT: [
      { id: "gpt-4o-mini", label: "GPT-4o mini" },
      { id: "gpt-4.1-mini", label: "GPT-4.1 mini" },
      { id: "gpt-4.1", label: "GPT-4.1" },
      { id: "o4-mini", label: "o4-mini" },
      { id: "o3", label: "o3" },
    ],
    IMAGE: [
      { id: "gpt-image-1", label: "GPT Image 1" },
      { id: "dall-e-3", label: "DALL·E 3" },
    ],
  },
  GOOGLE: {
    TEXT: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
      { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
    ],
    IMAGE: [
      { id: "gemini-3.1-flash-image-preview", label: "Gemini 3.1 Flash (imagen)" },
    ],
  },
  OPENROUTER: {
    TEXT: [
      { id: "openai/gpt-4.1-mini", label: "OpenAI · GPT-4.1 mini" },
      { id: "openai/gpt-4o-mini", label: "OpenAI · GPT-4o mini" },
      { id: "google/gemini-2.5-flash", label: "Google · Gemini 2.5 Flash" },
      { id: "anthropic/claude-3.5-sonnet", label: "Anthropic · Claude 3.5 Sonnet" },
      { id: "meta-llama/llama-3.3-70b-instruct", label: "Meta · Llama 3.3 70B" },
    ],
    IMAGE: [
      { id: "openai/gpt-image-1", label: "OpenAI · GPT Image 1" },
      { id: "google/gemini-2.5-flash-image", label: "Google · Gemini 2.5 Flash (imagen)" },
      { id: "black-forest-labs/flux-1.1-pro", label: "BFL · FLUX 1.1 Pro" },
    ],
  },
};

export function modelOptionsFor(provider: AiProvider, capability: AiModelCapability): ModelRef[] {
  return CATALOG[provider]?.[capability] ?? [];
}
