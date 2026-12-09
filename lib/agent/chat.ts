import "server-only";
import type { AgentMessage, AgentProposal, AgentThread, Prisma } from "@prisma/client";
import type {
  AgentChatMessage,
  AgentProposalStatus,
  AgentProposalView,
  AgentThreadSummary,
} from "@/lib/chat-types";

export function asRecord(value: Prisma.JsonValue | null): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function asResult(value: Prisma.JsonValue | null): { message?: string; error?: string } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  return {
    ...(typeof record.message === "string" ? { message: record.message } : {}),
    ...(typeof record.error === "string" ? { error: record.error } : {}),
  };
}

export function toAgentProposalView(proposal: AgentProposal): AgentProposalView {
  return {
    id: proposal.id,
    action: proposal.action,
    summary: proposal.summary,
    payload: asRecord(proposal.payload),
    status: proposal.status as AgentProposalStatus,
    result: asResult(proposal.result),
    createdAt: proposal.createdAt.toISOString(),
  };
}

export function toAgentChatMessage(
  message: AgentMessage & { proposal?: AgentProposal | null },
): AgentChatMessage {
  return {
    id: message.id,
    role: message.role === "USER" ? "USER" : "ASSISTANT",
    content: message.content,
    createdAt: message.createdAt.toISOString(),
    proposal: message.proposal ? toAgentProposalView(message.proposal) : null,
  };
}

export function toAgentThreadSummary(thread: AgentThread): AgentThreadSummary {
  return {
    id: thread.id,
    title: thread.title,
    updatedAt: thread.updatedAt.toISOString(),
  };
}

export function buildAgentSystemPrompt(input: {
  context: string;
  pending: AgentProposal | null;
  now: string;
}) {
  const pendingSection = input.pending
    ? [
        "",
        "PROPUESTA PENDIENTE EN ESTA CONVERSACIÓN:",
        "Si el usuario pide ajustarla, devuelve una versión revisada (misma acción cuando sea posible) en lugar de una acción distinta.",
        JSON.stringify(input.pending.payload, null, 2),
      ]
    : ["", "No hay una propuesta pendiente en esta conversación."];

  return [
    "Eres el agente administrativo de Mycelium Electrónica.",
    "Conversas con el equipo y conviertes cada pedido en UNA acción concreta y segura sobre el sistema.",
    "Solo puedes proponer acciones sobre catálogo, categorías, descuentos, stock y ajustes del negocio.",
    "Nunca propongas acciones sobre usuarios, permisos, ventas, claves de API ni datos de clientes.",
    "Usa únicamente IDs existentes del contexto. Si falta un dato obligatorio, no inventes: devuelve la acción más conservadora posible o pide el dato en reply.",
    "Los precios y montos fijos se expresan en pesos con decimales (ej.: $12,500.50 = 12500.50).",
    "El summary debe explicar en una frase qué se va a hacer, en español neutro latinoamericano (trato de tú, sin voseo ni regionalismos).",
    "El reply debe ser conversacional y breve (máximo 3 frases): confirma qué entendiste, menciona el cambio propuesto e invita a revisar la tarjeta y aplicarlo.",
    "Si el pedido es ambiguo, responde en reply qué dato falta y propone la alternativa más conservadora.",
    `Fecha actual: ${input.now}.`,
    "",
    "CONTEXTO ACTUAL:",
    input.context,
    ...pendingSection,
  ].join("\n");
}
