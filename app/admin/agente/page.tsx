import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { AgentChat } from "@/app/admin/agente/agent-chat";
import type { AgentProviderOption } from "@/lib/chat-types";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ThreadList } from "@/components/admin/thread-list";
import {
  applyProposalAction,
  deleteThreadAction as deleteAgentThreadAction,
  rejectProposalAction,
} from "@/app/admin/agente/actions";
import {
  toAgentChatMessage,
  toAgentProposalView,
  toAgentThreadSummary,
} from "@/lib/agent/chat";
import { describeProposal, normalizeProposalPayload } from "@/lib/agent/proposals";

export const dynamic = "force-dynamic";

const shortDate = new Intl.DateTimeFormat("es-419", { dateStyle: "short" });

export default async function AgentPage({
  searchParams,
}: {
  searchParams: Promise<{ hilo?: string }>;
}) {
  const user = await requirePermission("AI_USE");
  const { hilo } = await searchParams;

  const requestedThreadId = hilo && hilo !== "nueva" ? hilo : null;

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

  const agentProviders: AgentProviderOption[] = agentConfigs.map((config) => ({
    configId: config.id,
    label: config.label,
    provider: config.provider,
    modelIds: config.models.map((model) => model.modelId),
    defaultModelId:
      config.models.find((model) => model.isDefault)?.modelId ?? config.models[0]?.modelId,
  }));

  const activeThread = threadWithMessages
    ? {
        summary: toAgentThreadSummary(threadWithMessages),
        messages: [...threadWithMessages.messages]
          .reverse()
          .map((message) => toAgentChatMessage(message)),
      }
    : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Agente administrativo"
        description="Conversa para consultar o ajustar catálogo, categorías, descuentos, inventario y ajustes del negocio. Sin acceso a usuarios, ventas ni claves."
      />

      <div className={cn("grid min-w-0 gap-4 lg:items-start", threads.length > 0 && "lg:grid-cols-[240px_minmax(0,1fr)]")}>
        <ThreadList
          threads={threads.map((thread) => toAgentThreadSummary(thread))}
          activeId={activeThread?.summary.id ?? null}
          basePath="/admin/agente"
          deleteAction={deleteAgentThreadAction}
        />

        <AgentChat
          key={activeThread?.summary.id ?? "nueva"}
          threadId={activeThread?.summary.id ?? null}
          initialMessages={activeThread?.messages ?? []}
          agentProviders={agentProviders}
        />
      </div>

      {legacyProposals.length > 0 ? (
        <section className="rounded-2xl border border-amber-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-extrabold text-brand-navy">Propuestas sin conversación</h2>
            <Badge tone="amber">{legacyProposals.length}</Badge>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Se generaron antes del chat. Puedes aplicarlas o descartarlas igual que siempre.
          </p>
          <ul className="mt-3 divide-y divide-slate-100">
            {legacyProposals.map((proposal) => {
              const view = toAgentProposalView(proposal);
              const described = describeProposal(
                normalizeProposalPayload(proposal.payload as Record<string, unknown>),
              );
              return (
                <li
                  key={proposal.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="navy">{described.label}</Badge>
                      <span className="text-[11px] text-slate-400">
                        {shortDate.format(proposal.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 break-words text-sm font-semibold text-brand-navy">
                      {view.summary}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <ActionForm action={applyProposalAction} successMessage="Propuesta aplicada.">
                      <input type="hidden" name="proposalId" value={proposal.id} />
                      <SubmitButton size="sm" pendingLabel="Aplicando…">
                        Aplicar
                      </SubmitButton>
                    </ActionForm>
                    <ActionForm action={rejectProposalAction} successMessage="Propuesta descartada.">
                      <input type="hidden" name="proposalId" value={proposal.id} />
                      <SubmitButton
                        size="sm"
                        variant="ghost"
                        className="text-slate-500 hover:bg-slate-100"
                        pendingLabel="Descartando…"
                      >
                        Descartar
                      </SubmitButton>
                    </ActionForm>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
