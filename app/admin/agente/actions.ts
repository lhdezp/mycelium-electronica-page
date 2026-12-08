"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { agentActionSchema } from "@/lib/agent/proposals";
import { applyAgentAction } from "@/lib/agent/apply";

export async function applyProposalAction(formData: FormData) {
  const user = await requirePermission("AI_USE");
  const proposalId = String(formData.get("proposalId") ?? "");
  if (!proposalId) return;

  const proposal = await db.agentProposal.findUnique({ where: { id: proposalId } });
  if (!proposal || proposal.status !== "PENDING" || proposal.userId !== user.id) return;

  // Claim the proposal atomically. A second concurrent click gets count 0 and
  // cannot apply the same change twice.
  const claimed = await db.agentProposal.updateMany({
    where: { id: proposalId, userId: user.id, status: "PENDING" },
    data: { status: "PROCESSING" },
  });
  if (claimed.count === 0) return;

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
      revalidatePath("/admin/agente");
      return;
    }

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
  }

  revalidatePath("/admin/agente");
  revalidatePath("/admin/catalogo");
  revalidatePath("/admin/inventario");
  revalidatePath("/admin/descuentos");
  revalidatePath("/admin/ajustes");
  revalidatePath("/");
}

export async function rejectProposalAction(formData: FormData) {
  const user = await requirePermission("AI_USE");
  const proposalId = String(formData.get("proposalId") ?? "");
  if (!proposalId) return;

  const updated = await db.agentProposal.updateMany({
    where: { id: proposalId, userId: user.id, status: "PENDING" },
    data: { status: "REJECTED", appliedAt: new Date() },
  });
  if (updated.count === 0) return;

  revalidatePath("/admin/agente");
}

export async function deleteProposalAction(formData: FormData) {
  const user = await requirePermission("AI_USE");
  const proposalId = String(formData.get("proposalId") ?? "");
  if (!proposalId) return;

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
}
