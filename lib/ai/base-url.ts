import "server-only";

// Los proveedores compatibles con la API de OpenAI se registran con
// `provider = OPENAI` más una URL base propia. Este módulo centraliza la
// normalización de esa URL para que no haya variantes guardadas en la base
// (`.../v1/`, `.../v1/chat/completions`, sin esquema, etc.).

const ENDPOINT_SUFFIXES = /\/(chat\/completions|completions|responses|models)$/i;

export function normalizeBaseUrl(value: string | null | undefined): string | null {
  let input = (value ?? "").trim();
  if (!input) return null;

  // Si pegaron el host sin esquema, asumimos HTTPS.
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(input)) {
    input = `https://${input}`;
  }

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error("La URL base no es válida. Usá el formato https://host/v1.");
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("La URL base debe empezar con http:// o https://.");
  }

  // Si pegaron el endpoint completo, dejamos solo la raíz de la API.
  const path = url.pathname
    .replace(/\/+$/, "")
    .replace(ENDPOINT_SUFFIXES, "")
    .replace(/\/+$/, "");

  url.pathname = path;
  url.search = "";
  url.hash = "";

  return url.toString().replace(/\/+$/, "");
}

export function providerModelsEndpoint(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/models`;
}

// Host legible para mostrar en la UI en lugar del enum cuando hay URL custom.
export function providerHost(baseUrl: string | null | undefined): string | null {
  if (!baseUrl) return null;
  try {
    return new URL(baseUrl).host;
  } catch {
    return baseUrl;
  }
}
