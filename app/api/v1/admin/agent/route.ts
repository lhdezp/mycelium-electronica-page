import { generateText, isStepCount, Output } from "ai";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import {
  agentTurnSchema,
  describeProposal,
  normalizeProposalPayload,
  type AgentProposal,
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
  toAgentProposalView,
  toAgentThreadSummary,
} from "@/lib/agent/chat";
import {
  applyAgentProposal,
  reworkProposal,
  type OperationOutcome,
} from "@/lib/agent/apply";
import { threadTitle } from "@/lib/chat-title";
import { resolveAgentProvider, recordProviderError, recordUsage } from "@/lib/ai/provider";
import { checkRateLimit } from "@/lib/ai/rate-limit";
import { getSettings } from "@/lib/settings";
import { jsonBody, requireStaffPermission, trimmed } from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({
  threadId: z.string().min(1).max(64).optional(),
  message: z.string().min(3).max(AGENT_MESSAGE_MAX_LENGTH),
  providerId: z.string().min(1).optional(),
  modelId: z.string().min(1).optional(),
});

type FailureReport = { index: number; message: string };

function proposalFromPayload(raw: Prisma.JsonValue | null): AgentProposal {
  const normalized = normalizeProposalPayload(raw);
  return {
    summary: normalized.summary,
    changes: normalized.changes.slice(0, 10),
  };
}

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "AI_USE");
    const url = new URL(request.url);
    const hilo = (url.searchParams.get("hilo") ?? "").trim();
    const requestedThreadId =
      (url.searchParams.get("threadId") ?? "").trim() ||
      (hilo && hilo !== "nueva" ? hilo : "");

    const [threads, threadWithMessages, legacyProposals, agentConfigs] = await Promise.all([
      db.agentThread.findMany({
        where: { userId: user.id },
        orderBy: { updatedAt: "desc" },
        take: 20,
      }),
      requestedThreadId
        ? db.agentThread.findFirst({
            where: { id: requestedThreadId, userId: user.id },
            include: {
              messages: {
                orderBy: { createdAt: "desc" },
                take: 80,
                include: { proposal: true },
              },
            },
          })
        : hilo === "nueva"
          ? Promise.resolve(null)
          : db.agentThread.findFirst({
              where: { userId: user.id },
              orderBy: { updatedAt: "desc" },
              include: {
                messages: {
                  orderBy: { createdAt: "desc" },
                  take: 80,
                  include: { proposal: true },
                },
              },
            }),
      db.agentProposal.findMany({
        where: { userId: user.id, status: "PENDING", message: null },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      db.aiProviderConfig.findMany({
        where: {
          isEnabled: true,
          apiKeyCipher: { not: null },
          models: { some: { capability: "TEXT" } },
        },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        select: {
          id: true,
          label: true,
          provider: true,
          models: {
            where: { capability: "TEXT" },
            orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
            select: { modelId: true, isDefault: true },
          },
        },
      }),
    ]);

    const activeThread = threadWithMessages
      ? {
          summary: toAgentThreadSummary(threadWithMessages),
          messages: [...threadWithMessages.messages]
            .reverse()
            .map((message) => toAgentChatMessage(message)),
        }
      : null;

    return apiJson({
      threads: threads.map((thread) => toAgentThreadSummary(thread)),
      activeThread,
      legacyProposals: legacyProposals.map((proposal) => {
        const described = describeProposal(
          normalizeProposalPayload(proposal.payload as Record<string, unknown>),
        );
        return {
          id: proposal.id,
          createdAt: proposal.createdAt.toISOString(),
          label: described.label,
          view: toAgentProposalView(proposal),
        };
      }),
      providers: agentConfigs.map((config) => ({
        configId: config.id,
        label: config.label,
        provider: config.provider,
        modelIds: config.models.map((model) => model.modelId),
        defaultModelId:
          config.models.find((model) => model.isDefault)?.modelId ??
          config.models[0]?.modelId,
      })),
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "AI_USE");
    const raw = await jsonBody(request);
    const action = trimmed(raw.action, "chat");

    if (action === "chat") {
      const limited = await checkRateLimit(`agent:${user.id}`, 20, 10).catch(() => ({
        allowed: true,
      }));
      if (!limited.allowed) {
        throw ApiError.rateLimited("Demasiadas solicitudes. Espera unos minutos.");
      }

      let payload: z.infer<typeof bodySchema>;
      try {
        payload = bodySchema.parse(raw);
      } catch {
        throw ApiError.badRequest("Pedido inválido.");
      }

      const prompt = payload.message.trim();

      const thread = payload.threadId
        ? await db.agentThread.findFirst({
            where: { id: payload.threadId, userId: user.id },
          })
        : null;
      if (payload.threadId && !thread) {
        throw ApiError.notFound("La conversación ya no está disponible.");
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
        throw ApiError.serviceUnavailable(
          "No hay proveedor de IA disponible. Configura uno en Proveedores IA.",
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
          console.warn(
            "[api/v1/admin/agent] tool calling no disponible; reintentando sin herramientas",
            error,
          );
          generated = await requestTurn(false);
        }

        const { output: turn, usage } = generated;
        if (!turn) throw new Error("El agente no devolvió una respuesta válida.");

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
                    : `MIXEDA-${proposal.changes.length}`,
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

        return apiJson({
          thread: toAgentThreadSummary(result.thread),
          message: toAgentChatMessage(result.message),
        });
      } catch (error) {
        console.error("[api/v1/admin/agent]", error);
        await recordProviderError(provider.configId, error);
        throw ApiError.serviceUnavailable(
          "El agente no pudo procesar el pedido. Prueba reformularlo.",
        );
      }
    }

    if (action === "apply") {
      const proposalId = trimmed(raw.proposalId);
      if (!proposalId) throw ApiError.badRequest("Propuesta inválida.");

      const proposal = await db.agentProposal.findUnique({ where: { id: proposalId } });
      if (!proposal || proposal.status !== "PENDING" || proposal.userId !== user.id) {
        throw ApiError.badRequest("La propuesta ya no está disponible.");
      }

      const claimed = await db.agentProposal.updateMany({
        where: { id: proposalId, userId: user.id, status: "PENDING" },
        data: { status: "PROCESSING" },
      });
      if (claimed.count === 0) throw ApiError.badRequest("La propuesta ya fue procesada.");

      try {
        const parsed = proposalFromPayload(proposal.payload);
        const result = await applyAgentProposal(parsed, user, {
          rework: (failed: OperationOutcome[]) => reworkProposal(parsed, failed),
        });

        const failures: FailureReport[] = result.failures.map((entry) => ({
          index: entry.index,
          message: entry.message,
        }));

        await db.agentProposal.update({
          where: { id: proposalId },
          data: {
            status: result.appliedOperations.length > 0 ? "APPLIED" : "REJECTED",
            result: {
              message: result.message,
              ...(failures.length > 0 ? { failures } : {}),
            },
            appliedAt: new Date(),
          },
        });

        for (const operation of result.appliedOperations) {
          await db.auditLog.create({
            data: {
              userId: user.id,
              action: `AGENT_${operation.action}`,
              entity: "AgentProposal",
              entityId: proposalId,
              after: operation as unknown as Prisma.InputJsonValue,
            },
          });
        }

        if (result.appliedOperations.length === 0) {
          throw ApiError.badRequest(result.message, { failures });
        }

        return apiJson({
          applied: result.appliedOperations.length,
          failures,
          message: result.message,
        });
      } catch (error) {
        if (error instanceof ApiError) throw error;
        const message =
          error instanceof Error && error.message
            ? error.message
            : "No pudimos aplicar la propuesta.";
        await db.agentProposal.update({
          where: { id: proposalId },
          data: {
            status: "REJECTED",
            result: { error: message },
            appliedAt: new Date(),
          },
        });
        throw ApiError.badRequest(message);
      }
    }

    if (action === "reject") {
      const proposalId = trimmed(raw.proposalId);
      if (!proposalId) throw ApiError.badRequest("Propuesta inválida.");
      const updated = await db.agentProposal.updateMany({
        where: { id: proposalId, userId: user.id, status: "PENDING" },
        data: { status: "REJECTED", appliedAt: new Date() },
      });
      if (updated.count === 0) throw ApiError.badRequest("La propuesta ya no está pendiente.");
      return apiJson({ message: "Propuesta descartada." });
    }

    if (action === "delete-proposal") {
      const proposalId = trimmed(raw.proposalId);
      if (!proposalId) throw ApiError.badRequest("Propuesta inválida.");
      await db.agentProposal.deleteMany({
        where: {
          id: proposalId,
          userId: user.id,
          status: { in: ["APPLIED", "REJECTED"] },
        },
      });
      return apiJson({ message: "Propuesta eliminada del historial." });
    }

    if (action === "delete-thread") {
      const threadId = trimmed(raw.id ?? raw.threadId);
      if (!threadId) throw ApiError.badRequest("Conversación inválida.");
      const thread = await db.agentThread.findFirst({
        where: { id: threadId, userId: user.id },
        select: { id: true },
      });
      if (!thread) throw ApiError.notFound("La conversación ya no existe.");

      await db.$transaction([
        db.agentProposal.deleteMany({
          where: {
            userId: user.id,
            status: { not: "PROCESSING" },
            message: { is: { threadId: thread.id } },
          },
        }),
        db.agentThread.delete({ where: { id: thread.id } }),
      ]);
      return apiJson({ message: "Conversación eliminada." });
    }

    throw ApiError.badRequest("Acción no válida.");
  });
}
