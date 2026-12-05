"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission, getCurrentUser } from "@/lib/auth-helpers";
import { agentActionSchema } from "@/lib/agent/proposals";
import { applyAgentAction } from "@/lib/agent/apply";

export async function applyProposalAction(formData: FormData) {
  const user = await requirePermission("AI_USE");
  const proposalId = String(formData.get("proposalId") ?? "");
  if (!proposalId) return;

  const proposal = await db.agentProposal.findUnique({ where: { id: proposalId } });
  if (!proposal || proposal.status !== "PENDING") return;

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

  revalidatePath("/admin/agente");
  revalidatePath("/admin/catalogo");
  revalidatePath("/admin/inventario");
  revalidatePath("/admin/descuentos");
  revalidatePath("/admin/ajustes");
  revalidatePath("/");
}

export async function rejectProposalAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return;
  const proposalId = String(formData.get("proposalId") ?? "");
  if (!proposalId) return;

  const proposal = await db.agentProposal.findUnique({ where: { id: proposalId } });
  if (!proposal || proposal.status !== "PENDING") return;

  await db.agentProposal.update({
    where: { id: proposalId },
    data: { status: "REJECTED", appliedAt: new Date() },
  });

  revalidatePath("/admin/agente");
}
