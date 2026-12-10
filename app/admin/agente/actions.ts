"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import {
  normalizeProposalPayload,
  type AgentProposal,
} from "@/lib/agent/proposals";
import {
  applyAgentProposal,
  reworkProposal,
  type OperationOutcome,
} from "@/lib/agent/apply";
import { fail, ok, type ActionResult } from "@/lib/action-result";

type FailureReport = { index: number; message: string };

export type ApplyProposalOutcome = ActionResult & { failures?: FailureReport[] };

function proposalFromPayload(raw: Prisma.JsonValue | null): AgentProposal {
  const normalized = normalizeProposalPayload(raw);
  const changes = normalized.changes.slice(0, 10);
  return {
    summary: normalized.summary,
    changes,
  };
}

export async function applyProposalAction(formData: FormData): Promise<ApplyProposalOutcome> {
  const user = await requirePermission("AI_USE");
  const proposalId = String(formData.get("proposalId") ?? "");
  if (!proposalId) return fail("Propuesta inválida.");

  const proposal = await db.agentProposal.findUnique({ where: { id: proposalId } });
  if (!proposal || proposal.status !== "PENDING" || proposal.userId !== user.id) {
    return fail("La propuesta ya no está disponible.");
  }

  const claimed = await db.agentProposal.updateMany({
    where: { id: proposalId, userId: user.id, status: "PENDING" },
    data: { status: "PROCESSING" },
  });
  if (claimed.count === 0) return fail("La propuesta ya fue procesada.");

  let outcome: ActionResult & { failures?: FailureReport[] };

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

    outcome = (result.appliedOperations.length > 0
      ? ok(result.message)
      : fail(result.message)) as ApplyProposalOutcome;
    outcome.failures = failures;
  } catch (error) {
    await db.agentProposal.update({
      where: { id: proposalId },
      data: {
        status: "REJECTED",
        result: {
          error: error instanceof Error ? error.message : "No pudimos aplicar la propuesta.",
        },
        appliedAt: new Date(),
      },
    });
    outcome = fail(
      error instanceof Error && error.message
        ? error.message
        : "No pudimos aplicar la propuesta.",
    ) as ApplyProposalOutcome;
    outcome.failures = [];
  }

  revalidatePath("/admin/agente");
  revalidatePath("/admin/catalogo");
  revalidatePath("/admin/inventario");
  revalidatePath("/admin/descuentos");
  revalidatePath("/admin/ajustes");
  revalidatePath("/");
  return outcome;
}

export async function rejectProposalAction(formData: FormData): Promise<ActionResult> {
  const user = await requirePermission("AI_USE");
  const proposalId = String(formData.get("proposalId") ?? "");
  if (!proposalId) return fail("Propuesta inválida.");

  const updated = await db.agentProposal.updateMany({
    where: { id: proposalId, userId: user.id, status: "PENDING" },
    data: { status: "REJECTED", appliedAt: new Date() },
  });
  if (updated.count === 0) return fail("La propuesta ya no está pendiente.");

  revalidatePath("/admin/agente");
  return ok("Propuesta descartada.");
}

export async function deleteProposalAction(formData: FormData): Promise<ActionResult> {
  const user = await requirePermission("AI_USE");
  const proposalId = String(formData.get("proposalId") ?? "");
  if (!proposalId) return fail("Propuesta inválida.");

  await db.agentProposal.deleteMany({
    where: {
      id: proposalId,
      userId: user.id,
      status: { in: ["APPLIED", "REJECTED"] },
    },
  });

  revalidatePath("/admin/agente");
  return ok("Propuesta eliminada del historial.");
}
