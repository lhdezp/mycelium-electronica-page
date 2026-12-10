import { generateText, Output } from "ai";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { getCurrentUser, can } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import {
  agentTurnSchema,
  normalizeProposalPayload,
} from "@/lib/agent/proposals";
import { buildAgentContext } from "@/lib/agent/context";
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
import { resolveProvider, recordProviderError, recordUsage } from "@/lib/ai/provider";
import { checkRateLimit } from "@/lib/ai/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({
  threadId: z.string().min(1).max(64).optional(),
  message: z.string().min(3).max(AGENT_MESSAGE_MAX_LENGTH),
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

  const provider = await resolveProvider();
  if (!provider) {
    return Response.json(
      { error: "No hay proveedor de IA disponible. Configura uno en Proveedores IA." },
      { status: 503 },
    );
  }

  const context = await buildAgentContext();
  const system = buildAgentSystemPrompt({
    context,
    pending: pending ? normalizeProposalPayload(pending.payload) : null,
    now: new Date().toISOString(),
  });

  try {
    const { output: turn, usage } = await generateText({
      model: provider.model,
      output: Output.object({ schema: agentTurnSchema }),
      system,
      messages: buildAgentMessages(history.reverse(), prompt),
      temperature: 0.2,
      maxOutputTokens: Math.max(3000, provider.maxOutputTokens),
    });

    if (!turn) {
      throw new Error("El agente no devolvió una propuesta válida.");
    }

    if (turn.proposal.changes.length === 0) {
      throw new Error("El agente no devolvió cambios para aplicar.");
    }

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

      // A revised request replaces the previous pending proposal instead of
      // accumulating stale cards in the same conversation.
      await tx.agentProposal.updateMany({
        where: {
          userId: user.id,
          status: "PENDING",
          message: { is: { threadId: threadRecord.id } },
        },
        data: { status: "SUPERSEDED", appliedAt: new Date() },
      });

      const proposal = await tx.agentProposal.create({
        data: {
          userId: user.id,
          action:
            turn.proposal.changes.length === 1
              ? (turn.proposal.changes[0].action as string)
              : `MIXED×${turn.proposal.changes.length}`,
          summary: turn.proposal.summary,
          payload: turn.proposal as unknown as Prisma.InputJsonValue,
          status: "PENDING",
        },
      });

      const assistantMessage = await tx.agentMessage.create({
        data: {
          threadId: threadRecord.id,
          role: "ASSISTANT",
          content: turn.reply,
          proposalId: proposal.id,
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
