"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { agentActionSchema } from "@/lib/agent/proposals";
import { applyAgentAction } from "@/lib/agent/apply";
import { fail, ok, type ActionResult } from "@/lib/action-result";

export async function applyProposalAction(formData: FormData): Promise<ActionResult> {
  const user = await requirePermission("AI_USE");
  const proposalId = String(formData.get("proposalId") ?? "");
  if (!proposalId) return fail("Propuesta inválida.");

  const proposal = await db.agentProposal.findUnique({ where: { id: proposalId } });
  if (!proposal || proposal.status !== "PENDING" || proposal.userId !== user.id) {
    return fail("La propuesta ya no está disponible.");
  }

  // Claim the proposal atomically. A second concurrent click gets count 0 and
  // cannot apply the same change twice.
  const claimed = await db.agentProposal.updateMany({
    where: { id: proposalId, userId: user.id, status: "PENDING" },
    data: { status: "PROCESSING" },
  });
  if (claimed.count === 0) return fail("La propuesta ya fue procesada.");

  let outcome: ActionResult;
  try {
    const parsed = agentActionSchema.safeParse(proposal.payload);
    if (!parsed.success) {
      await db.agentProposal.update({
        where: { id: proposalId },
        data: {
          status: "REJECTED",
          result: { error: "La propuesta guardada no es válida." },
          appliedAt: new Date(),
        },
      });
      outcome = fail("La propuesta guardada no es válida.");
    } else {
      const result = await applyAgentAction(parsed.data, user);

      await db.agentProposal.update({
        where: { id: proposalId },
        data: {
          status: result.ok ? "APPLIED" : "REJECTED",
          result: result.ok ? { message: result.message } : { error: result.error },
          appliedAt: new Date(),
        },
      });

      if (result.ok) {
        await db.auditLog.create({
          data: {
            userId: user.id,
            action: `AGENT_${parsed.data.action}`,
            entity: "AgentProposal",
            entityId: proposalId,
            after: parsed.data as unknown as Prisma.InputJsonValue,
          },
        });
        outcome = ok(result.message);
      } else {
        outcome = fail(result.error);
      }
    }
  } catch (error) {
    await db.agentProposal.update({
      where: { id: proposalId },
      data: {
        status: "REJECTED",
        result: {
          error:
            error instanceof Error ? error.message : "No pudimos aplicar la propuesta.",
        },
        appliedAt: new Date(),
      },
    });
    outcome = fail(
      error instanceof Error && error.message
        ? error.message
        : "No pudimos aplicar la propuesta.",
    );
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

  // Only remove settled proposals from the history. Pending or in-flight
  // proposals must go through reject/apply so an agent change cannot be lost.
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
