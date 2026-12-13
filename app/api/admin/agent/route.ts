import { generateText, isStepCount, Output } from "ai";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { getCurrentUser, can } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import {
  agentTurnSchema,
  normalizeProposalPayload,
} from "@/lib/agent/proposals";
import { buildAgentContext } from "@/lib/agent/context";
import { agentTools } from "@/lib/agent/tools";
import {
  buildAgentMessages,
  AGENT_HISTORY_LIMIT,
  AGENT_MESSAGE_MAX_LENGTH,
} from "@/lib/agent/history";
import {
  buildAgentSystemPrompt,
  toAgentChatMessage,
  toAgentThreadSummary,
} from "@/lib/agent/chat";
import { threadTitle } from "@/lib/chat-title";
import { resolveAgentProvider, recordProviderError, recordUsage } from "@/lib/ai/provider";
import { checkRateLimit } from "@/lib/ai/rate-limit";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({
  threadId: z.string().min(1).max(64).optional(),
  message: z.string().min(3).max(AGENT_MESSAGE_MAX_LENGTH),
  providerId: z.string().min(1).optional(),
  modelId: z.string().min(1).optional(),
});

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

  let payload: z.infer<typeof bodySchema>;
  try {
    payload = bodySchema.parse(await request.json());
  } catch {
    return Response.json({ error: "Pedido inválido." }, { status: 400 });
  }

  const prompt = payload.message.trim();

  const thread = payload.threadId
    ? await db.agentThread.findFirst({
        where: { id: payload.threadId, userId: user.id },
      })
    : null;

  if (payload.threadId && !thread) {
    return Response.json({ error: "La conversación ya no está disponible." }, { status: 404 });
  }

  const [history, pending] = await Promise.all([
    thread
      ? db.agentMessage.findMany({
          where: { threadId: thread.id },
          orderBy: { createdAt: "desc" },
          take: AGENT_HISTORY_LIMIT,
          select: { role: true, content: true },
        })
      : Promise.resolve([]),
    thread
      ? db.agentProposal.findFirst({
          where: {
            userId: user.id,
            status: "PENDING",
            message: { is: { threadId: thread.id } },
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve(null),
  ]);

  const provider = await resolveAgentProvider(payload.providerId, payload.modelId);
  if (!provider) {
    return Response.json(
      { error: "No hay proveedor de IA disponible. Configura uno en Proveedores IA." },
      { status: 503 },
    );
  }

  const context = await buildAgentContext();
  const settings = await getSettings();
  const system = buildAgentSystemPrompt({
    context,
    pending: pending ? normalizeProposalPayload(pending.payload) : null,
    now: new Date().toISOString(),
    businessName: settings.businessName,
  });
  const messages = buildAgentMessages(history.reverse(), prompt);
  const activeProvider = provider;

  const requestTurn = (withTools: boolean) =>
    generateText({
      model: activeProvider.model,
      output: Output.object({ schema: agentTurnSchema }),
      system,
      messages,
      temperature: 0.2,
      maxOutputTokens: Math.max(6000, activeProvider.maxOutputTokens),
      ...(withTools ? { tools: agentTools, stopWhen: isStepCount(6) } : {}),
    });

  try {
    let generated: Awaited<ReturnType<typeof requestTurn>>;
    try {
      generated = await requestTurn(true);
    } catch (error) {
      // Algunos proveedores compatibles con OpenAI no soportan tool calling.
      // Reintentamos una vez sin herramientas para no romper el chat.
      console.warn(
        "[admin/agent] tool calling no disponible; reintentando sin herramientas",
        error,
      );
      generated = await requestTurn(false);
    }

    const { output: turn, usage } = generated;

    if (!turn) {
      throw new Error("El agente no devolvió una respuesta válida.");
    }

    const proposal =
      turn.proposal && turn.proposal.changes.length > 0
        ? { summary: turn.proposal.summary, changes: turn.proposal.changes }
        : null;

    await recordUsage({
      provider: provider.provider,
      model: provider.modelId,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    });

    const result = await db.$transaction(async (tx) => {
      const threadRecord =
        thread ??
        (await tx.agentThread.create({
          data: { userId: user.id, title: threadTitle(prompt) },
        }));

      await tx.agentMessage.create({
        data: { threadId: threadRecord.id, role: "USER", content: prompt },
      });

      let proposalId: string | null = null;

      if (proposal) {
        // A revised request replaces the previous pending proposal instead of
        // accumulating stale cards in the same conversation. A read-only turn
        // keeps the pending proposal untouched.
        await tx.agentProposal.updateMany({
          where: {
            userId: user.id,
            status: "PENDING",
            message: { is: { threadId: threadRecord.id } },
          },
          data: { status: "SUPERSEDED", appliedAt: new Date() },
        });

        const proposalRecord = await tx.agentProposal.create({
          data: {
            userId: user.id,
            action:
              proposal.changes.length === 1
                ? (proposal.changes[0].action as string)
                : `MIXED×${proposal.changes.length}`,
            summary: proposal.summary,
            payload: proposal as unknown as Prisma.InputJsonValue,
            status: "PENDING",
          },
        });

        proposalId = proposalRecord.id;
      }

      const assistantMessage = await tx.agentMessage.create({
        data: {
          threadId: threadRecord.id,
          role: "ASSISTANT",
          content: turn.reply,
          proposalId,
        },
        include: { proposal: true },
      });

      await tx.agentThread.update({
        where: { id: threadRecord.id },
        data: { updatedAt: new Date() },
      });

      return { thread: threadRecord, message: assistantMessage };
    });

    return Response.json({
      thread: toAgentThreadSummary(result.thread),
      message: toAgentChatMessage(result.message),
    });
  } catch (error) {
    console.error("[admin/agent]", error);
    await recordProviderError(provider.configId, error);
    return Response.json(
      { error: "El agente no pudo procesar el pedido. Prueba reformularlo." },
      { status: 503 },
    );
  }
}
