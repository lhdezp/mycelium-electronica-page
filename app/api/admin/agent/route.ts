import { generateText, Output } from "ai";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { getCurrentUser, can } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import { agentActionSchema, buildAgentContext } from "@/lib/agent/proposals";
import { resolveProvider, recordProviderError, recordUsage } from "@/lib/ai/provider";
import { checkRateLimit } from "@/lib/ai/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({ prompt: z.string().min(3).max(2000) });

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });
  if (!can(user, "AI_USE")) {
    return Response.json({ error: "No tienes permiso para usar el agente." }, { status: 403 });
  }

  const limited = await checkRateLimit(`agent:${user.id}`, 20, 10).catch(() => ({ allowed: true }));
  if (!limited.allowed) {
    return Response.json({ error: "Demasiadas solicitudes. Espera unos minutos." }, { status: 429 });
  }

  let prompt: string;
  try {
    prompt = bodySchema.parse(await request.json()).prompt;
  } catch {
    return Response.json({ error: "Pedido inválido." }, { status: 400 });
  }

  const provider = await resolveProvider();
  if (!provider) {
    return Response.json(
      { error: "No hay proveedor de IA disponible. Configura uno en Proveedores IA." },
      { status: 503 },
    );
  }

  const context = await buildAgentContext();
  const now = new Date().toISOString();

  const system = [
    "Eres el agente administrativo de Mycelium Electrónica.",
    "Conviertes pedidos en lenguaje natural en UNA acción concreta y segura sobre el sistema.",
    "Solo puedes proponer acciones sobre catálogo, categorías, descuentos, stock y ajustes del negocio.",
    "Nunca propongas acciones sobre usuarios, permisos, ventas, claves de API ni datos de clientes.",
    "Usa únicamente IDs existentes del contexto. Si falta un dato obligatorio, no inventes: devuelve la acción más conservadora posible o un resumen pidiendo el dato.",
    "Los precios y montos fijos se expresan en pesos con decimales (ej.: $12,500.50 = 12500.50).",
    "El resumen debe explicar en una frase qué se va a hacer, en español neutro latinoamericano (trato de tú, sin voseo ni regionalismos).",
    `Fecha actual: ${now}.`,
    "",
    "CONTEXTO ACTUAL:",
    context,
  ].join("\n");

  try {
    const { output: object, usage } = await generateText({
      model: provider.model,
      output: Output.object({ schema: agentActionSchema }),
      system,
      prompt,
      temperature: 0.2,
      maxOutputTokens: Math.max(800, provider.maxOutputTokens),
    });

    if (!object) {
      throw new Error("El agente no devolvió una propuesta válida.");
    }

    await recordUsage({
      provider: provider.provider,
      model: provider.modelId,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    });

    const proposal = await db.agentProposal.create({
      data: {
        userId: user.id,
        action: object.action,
        summary: object.summary,
        payload: object as unknown as Prisma.InputJsonValue,
        status: "PENDING",
      },
    });

    return Response.json({ proposal: { id: proposal.id, summary: object.summary, action: object.action } });
  } catch (error) {
    await recordProviderError(provider.configId, error);
    return Response.json(
      { error: "El agente no pudo procesar el pedido. Prueba reformularlo." },
      { status: 503 },
    );
  }
}
