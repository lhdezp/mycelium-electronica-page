import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader, EmptyState } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { AgentComposer } from "@/app/admin/agente/agent-composer";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  applyProposalAction,
  deleteProposalAction,
  rejectProposalAction,
} from "@/app/admin/agente/actions";

export const dynamic = "force-dynamic";

const actionLabels: Record<string, string> = {
  CREATE_ITEM: "Crear ítem",
  UPDATE_ITEM: "Editar ítem",
  CREATE_CATEGORY: "Crear categoría",
  UPDATE_CATEGORY: "Editar categoría",
  CREATE_DISCOUNT: "Crear descuento",
  UPDATE_DISCOUNT: "Editar descuento",
  SET_STOCK: "Ajustar stock",
  UPDATE_SETTINGS: "Actualizar ajustes",
};

export default async function AgentPage() {
  const user = await requirePermission("AI_USE");

  const proposals = await db.agentProposal.findMany({
    where: { userId: user.id },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 30,
  });

  const pending = proposals.filter((proposal) => proposal.status === "PENDING");
  const history = proposals.filter((proposal) => proposal.status !== "PENDING");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Agente administrativo"
        description="Cambios sobre catálogo, categorías, descuentos, inventario y ajustes del negocio. Sin acceso a usuarios, ventas ni claves."
      />

      <AgentComposer />

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-[0.16em] text-slate-500">
          Propuestas pendientes ({pending.length})
        </h2>
        {pending.length === 0 ? (
          <EmptyState
            title="No hay propuestas pendientes"
            description="Cuando le pidas un cambio al agente, va a aparecer aquí para que lo confirmes."
          />
        ) : (
          <div className="space-y-3">
            {pending.map((proposal) => {
              const payload = proposal.payload as Record<string, unknown>;
              return (
                <div key={proposal.id} className="rounded-2xl border border-amber-200 bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="amber">{actionLabels[proposal.action] ?? proposal.action}</Badge>
                        <span className="text-[11px] text-slate-400">
                          {new Intl.DateTimeFormat("es-419", {
                            dateStyle: "short",
                            timeStyle: "short",
                          }).format(proposal.createdAt)}
                        </span>
                      </div>
                      <p className="mt-2 break-words text-sm font-bold text-brand-navy">{proposal.summary}</p>
                    </div>
                  </div>

                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs font-bold text-brand-blue">
                      Ver detalle técnico
                    </summary>
                    <pre className="mt-2 max-h-64 max-w-full overflow-auto rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600">
                      {JSON.stringify(payload, null, 2)}
                    </pre>
                  </details>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <ActionForm action={applyProposalAction} successMessage="Propuesta aplicada.">
                      <input type="hidden" name="proposalId" value={proposal.id} />
                      <SubmitButton size="sm" pendingLabel="Aplicando…">Aplicar cambio</SubmitButton>
                    </ActionForm>
                    <ActionForm action={rejectProposalAction} successMessage="Propuesta descartada.">
                      <input type="hidden" name="proposalId" value={proposal.id} />
                      <SubmitButton size="sm" variant="ghost" className="text-slate-500 hover:bg-slate-100" pendingLabel="Descartando…">
                        Descartar
                      </SubmitButton>
                    </ActionForm>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {history.length > 0 ? (
        <section>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-[0.16em] text-slate-500">
            Historial reciente
          </h2>
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <ul className="divide-y divide-slate-100">
              {history.map((proposal) => (
                <li key={proposal.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-brand-navy">
                      {proposal.summary}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {actionLabels[proposal.action] ?? proposal.action} ·{" "}
                      {new Intl.DateTimeFormat("es-419", {
                        dateStyle: "short",
                        timeStyle: "short",
                      }).format(proposal.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    <Badge
                      tone={
                        proposal.status === "APPLIED"
                          ? "green"
                          : proposal.status === "PROCESSING"
                            ? "amber"
                            : "slate"
                      }
                    >
                      {proposal.status === "APPLIED"
                        ? "Aplicada"
                        : proposal.status === "PROCESSING"
                          ? "Procesando"
                          : "Descartada"}
                    </Badge>
                    {proposal.status !== "PROCESSING" ? (
                      <ActionForm action={deleteProposalAction} successMessage="Propuesta eliminada del historial.">
                        <input type="hidden" name="proposalId" value={proposal.id} />
                        <ConfirmSubmit
                          confirmMessage="¿Eliminar esta propuesta del historial? No revierte cambios ya aplicados."
                          pendingLabel="Eliminando…"
                          size="sm"
                          variant="ghost"
                          className="text-red-600 hover:bg-red-50"
                        >
                          Eliminar
                        </ConfirmSubmit>
                      </ActionForm>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </div>
  );
}
