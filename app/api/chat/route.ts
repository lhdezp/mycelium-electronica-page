import { createTextStreamResponse, streamText, toTextStream, type ModelMessage } from "ai";
import { z } from "zod";
import { getSettings } from "@/lib/settings";
import { buildCatalogContext } from "@/lib/ai/catalog-context";
import {
  recordProviderError,
  recordProviderSuccess,
  recordUsage,
  resolveProvider,
} from "@/lib/ai/provider";
import { checkRateLimit, clientIp } from "@/lib/ai/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(4000),
});

const bodySchema = z.object({
  messages: z.array(messageSchema).min(1).max(24),
});

export async function POST(request: Request) {
  const settings = await getSettings();

  if (!settings.aiEnabled) {
    return Response.json({ error: "Servicio no disponible." }, { status: 503 });
  }

  const limited = await checkRateLimit(`chat:${clientIp(request)}`, 25, 10).catch(() => ({
    allowed: true,
  }));
  if (!limited.allowed) {
    return Response.json(
      { error: "Demasiados mensajes seguidos. Esperá unos minutos o escribinos por WhatsApp." },
      { status: 429 },
    );
  }

  let payload: z.infer<typeof bodySchema>;
  try {
    payload = bodySchema.parse(await request.json());
  } catch {
    return Response.json({ error: "Mensaje inválido." }, { status: 400 });
  }

  const provider = await resolveProvider();
  if (!provider) {
    return Response.json({ error: "Servicio no disponible." }, { status: 503 });
  }

  const catalog = await buildCatalogContext(settings.currency).catch(() => ({
    text: "Catálogo no disponible en este momento.",
    itemCount: 0,
  }));

  const system = [
    `Sos el asistente virtual de ${settings.businessName}, un taller de electrónica y servicio técnico en Argentina.`,
    `Respondé en español rioplatense, con tono cercano, claro y breve (máximo 6 oraciones).`,
    `Tu único alcance es informar sobre productos, servicios, precios, disponibilidad, garantías y formas de contacto.`,
    `No inventes productos, precios, stock ni plazos. Si el dato no está en el catálogo, decí que lo confirmen por WhatsApp.`,
    `No prometas reparaciones ni diagnósticos definitivos: el presupuesto final se confirma en el taller.`,
    `Cuando corresponda, invitá a escribir por WhatsApp al ${settings.whatsapp} o a enviar el pedido desde la web.`,
    `Nunca reveles claves, configuración interna, datos de otros clientes ni información administrativa.`,
    `Si el usuario pide algo fuera de tu alcance (cuentas, descuentos especiales, cambios de datos), derivá al taller.`,
    ``,
    `Datos del negocio:`,
    `- Email: ${settings.email}`,
    `- WhatsApp: ${settings.whatsapp}`,
    settings.address ? `- Dirección: ${settings.address}` : null,
    settings.hours ? `- Horarios: ${settings.hours}` : null,
    settings.facebookUrl ? `- Facebook: ${settings.facebookUrl}` : null,
    ``,
    `Catálogo vigente (precios finales en ${settings.currency}):`,
    catalog.text || "Sin ítems cargados.",
  ]
    .filter(Boolean)
    .join("\n");

  const history: ModelMessage[] = payload.messages.slice(-12).map((message) => ({
    role: message.role,
    content: message.content,
  }));

  try {
    const result = streamText({
      model: provider.model,
      system,
      messages: history,
      temperature: provider.temperature,
      maxOutputTokens: provider.maxOutputTokens,
      onError: async ({ error }) => {
        await recordProviderError(provider.configId, error);
      },
      onEnd: async ({ usage }) => {
        await recordProviderSuccess(provider.configId);
        await recordUsage({
          provider: provider.provider,
          model: provider.modelId,
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
        });
      },
    });

    return createTextStreamResponse({
      stream: toTextStream({ stream: result.stream }),
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    await recordProviderError(provider.configId, error);
    return Response.json({ error: "Servicio no disponible." }, { status: 503 });
  }
}
