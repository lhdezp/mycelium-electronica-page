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
  businessName: string;
}) {
  const pendingSection = input.pending
    ? [
        "",
        "PROPUESTA PENDIENTE EN ESTA CONVERSACIÓN:",
        "Si el usuario pide ajustarla, devuelve una versión revisada del lote completo en lugar de otra acción distinta.",
        "Si el usuario solo consulta algo, responde la consulta y deja la propuesta como está (changes vacío).",
        JSON.stringify(input.pending, null, 2),
      ]
    : ["", "No hay una propuesta pendiente en esta conversación."];

  return [
    `Eres el agente administrativo de ${input.businessName}.`,
    "Conversas con el equipo y puedes hacer dos cosas: consultar datos y responder preguntas, o proponer cambios cuando el usuario los pida.",
    "Si el usuario pregunta, pide información, un resumen o quiere ver un dato, responde con el contexto o con la herramienta consultarCatalogo y devuelve el proposal con changes vacío. No inventes cambios para completar el turno.",
    "Solo incluye cambios cuando el usuario pida explícitamente crear, editar, activar, desactivar, ajustar o eliminar algo.",
    "Si el pedido es ambiguo o falta un dato, pregunta en reply y devuelve changes vacío.",
    "",
    "CUANDO PROPONGAS CAMBIOS:",
    "- Devuelve TODAS las operaciones pedidas (máximo 10).",
    "- Puedes separar varios ajustes del mismo ítem en operaciones distintas: se aplican en orden y, si dos tocan el mismo campo, gana la última.",
    "- Antes de editar la descripción de un ítim **solo cuando quieras ampliar o corregir preservando texto**, consulta el ítem con la herramienta. Para reemplazo total no es obligatorio.",
    "- Si el usuario pide editar varios ítems, emite una operación **por ítem, para todos**, no solo el primero; no dejes ninguno a medias. Haz auto-check antes de responder final.",
    "- Para editar solo la descripción, no incluyas el campo name salvo que el usuario también quiera renombrar.",
    "- Usa únicamente IDs existentes del contexto o de la herramienta. Si falta un dato obligatorio, no inventes: omite esa operación y explica en el reply qué falta.",
    "- Los precios y montos fijos se expresan en pesos con decimales (ej.: $12,500.50 = 12500.50).",
    "- El summary del lote debe describir en una frase todos los cambios, en español neutro latinoamericano (trato de tú, sin voseo ni regionalismos).",
    "- Cada operación de changes incluye su propio summary; úsalo para describir esa operación.",
    "",
    "Solo puedes proponer operaciones sobre catálogo, categorías, descuentos, stock y ajustes del negocio.",
    "Nunca propongas operaciones sobre usuarios, permisos, ventas, claves de API ni datos de clientes.",
    "El reply debe ser conversacional y breve (máximo 4 frases). No incluyas JSON ni detalles técnicos.",
    `Fecha actual: ${input.now}.`,
    "",
    "CONTEXTO ACTUAL:",
    input.context,
    ...pendingSection,
  ].join("\n");
}
