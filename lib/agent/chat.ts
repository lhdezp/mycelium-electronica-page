import "server-only";
import type { AgentMessage, AgentThread, Prisma } from "@prisma/client";
import { normalizeProposalPayload, type AgentProposal } from "@/lib/agent/proposals";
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

function asResult(value: Prisma.JsonValue | null): {
  message?: string;
  error?: string;
  failures?: { index: number; message: string }[];
} | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const result: { message?: string; error?: string; failures?: { index: number; message: string }[] } =
    {};
  if (typeof record.message === "string") result.message = record.message;
  if (typeof record.error === "string") result.error = record.error;
  if (Array.isArray(record.failures)) {
    result.failures = record.failures
      .filter((entry): entry is { index: number; message: string } =>
        typeof entry === "object" &&
        entry !== null &&
        "index" in entry &&
        "message" in entry,
      )
      .map((entry) => ({
        index: Number(entry.index),
        message: String(entry.message),
      }));
  }
  return Object.keys(result).length > 0 ? result : null;
}

export type AgentProposalRecord = {
  id: string;
  action: string;
  summary: string;
  payload: Prisma.JsonValue;
  status: string;
  result: Prisma.JsonValue | null;
  createdAt: Date;
};

export function toAgentProposalView(proposal: AgentProposalRecord): AgentProposalView {
  const normalized = normalizeProposalPayload(proposal.payload);
  return {
    id: proposal.id,
    action: proposal.action,
    summary: normalized.summary,
    payload: {
      changes: normalized.changes.map((operation) => ({
        action: operation.action,
        summary: operation.summary,
        payload: operation.payload,
      })),
    },
    status: proposal.status as AgentProposalStatus,
    result: asResult(proposal.result),
    createdAt: proposal.createdAt.toISOString(),
  };
}

export function toAgentChatMessage(
  message: AgentMessage & { proposal?: AgentProposalRecord | null },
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
        "Si el usuario pide ajustarla, devuelve una versión revisada del lote completo en lugar de otra acción distinta.",
        JSON.stringify(input.pending, null, 2),
      ]
    : ["", "No hay una propuesta pendiente en esta conversación."];

  return [
    "Eres el agente administrativo de Mycelium Electrónica.",
    "Conversas con el equipo y conviertes cada pedido en un LOTE de 1 a 10 operaciones seguras sobre el sistema.",
    "Devuelve TODAS las operaciones que el usuario pida; si pide 5, devuelve 5. Un ajuste de varios atributos del mismo ítem va en la misma operación, no en varias.",
    "Solo puedes proponer operaciones sobre catálogo, categorías, descuentos, stock y ajustes del negocio.",
    "Nunca propongas operaciones sobre usuarios, permisos, ventas, claves de API ni datos de clientes.",
    "Usa únicamente IDs existentes del contexto. Si falta un dato obligatorio, no inventes: omite esa operación y dilo en el reply.",
    "Los precios y montos fijos se expresan en pesos con decimales (ej.: $12,500.50 = 12500.50).",
    "El summary debe describir en una frase el lote completo, en español neutro latinoamericano (trato de tú, sin voseo ni regionalismos).",
    "Cada operación de changes incluye su propio summary; úsalo para describir esa operación.",
    "El reply debe ser conversacional y breve (máximo 3 frases): confirma qué entendiste, menciona cuántos cambios hay y qué son, e invita a revisar la tarjeta y aplicarlos.",
    "Si el pedido es ambiguo, responde en reply qué falta y propone el lote más conservador posible.",
    `Fecha actual: ${input.now}.`,
    "",
    "CONTEXTO ACTUAL:",
    input.context,
    ...pendingSection,
  ].join("\n");
}
