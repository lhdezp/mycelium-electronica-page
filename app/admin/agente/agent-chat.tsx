"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, Check, ChevronDown, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ChatBubble,
  ChatComposer,
  ChatEmptyState,
  ChatPanel,
  ChatThread,
} from "@/components/chat/chat-ui";
import {
  applyProposalAction,
  rejectProposalAction,
} from "@/app/admin/agente/actions";
import { describeProposal, normalizeProposalPayload } from "@/lib/agent/proposals";
import type {
  AgentChatMessage,
  AgentProposalView,
  AgentProviderOption,
  AgentTurnResponse,
} from "@/lib/chat-types";
import { localMessageMeta } from "@/lib/chat-local";

const examples = [
  "¿Qué productos tienen stock bajo?",
  "Muéstrame la descripción del SSD NVMe 1 TB",
  "Sube el precio del SSD NVMe 1 TB a $135.000",
  "Crea una categoría llamada Fuentes y muévela al final",
  "Aplica 10% de descuento a los servicios de diagnóstico",
  "Actualiza el WhatsApp del negocio a 5491123456789",
  "Fija el stock del cargador universal en 12 unidades en Sede Central",
];

const statusLabels: Record<AgentProposalView["status"], string> = {
  PENDING: "Pendiente",
  PROCESSING: "Aplicando",
  APPLIED: "Aplicada",
  REJECTED: "Descartada",
  SUPERSEDED: "Reemplazada",
};

const statusTones: Record<
  AgentProposalView["status"],
  "amber" | "blue" | "green" | "slate" | "red"
> = {
  PENDING: "amber",
  PROCESSING: "blue",
  APPLIED: "green",
  REJECTED: "slate",
  SUPERSEDED: "slate",
};

const dateFormatter = new Intl.DateTimeFormat("es-419", {
  dateStyle: "short",
  timeStyle: "short",
});

function ProposalCard({
  proposal,
  busy,
  onApply,
  onReject,
}: {
  proposal: AgentProposalView;
  busy: boolean;
  onApply: () => void;
  onReject: () => void;
}) {
  const pending = proposal.status === "PENDING";
  const normalized = normalizeProposalPayload(proposal.payload as Record<string, unknown>);
  const described = describeProposal(normalized);

  return (
    <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="navy">{described.label}</Badge>
        <Badge tone={statusTones[proposal.status]}>{statusLabels[proposal.status]}</Badge>
        <span className="text-[11px] text-slate-400">
          {dateFormatter.format(new Date(proposal.createdAt))}
        </span>
      </div>

      <p className="mt-2 break-words text-sm font-bold text-brand-navy">{proposal.summary}</p>

      {described.details.length > 0 ? (
        <ul className="mt-2 space-y-1 rounded-lg border border-amber-200/60 bg-white/70 p-2 text-xs text-slate-700">
          {described.details.map((detail, index) => (
            <li key={index} className="flex flex-wrap items-baseline gap-1.5">
              <span className="font-bold text-brand-navy">{detail.label}</span>
              {detail.target ? <span className="font-semibold text-slate-800">· {detail.target}</span> : null}
              <span className="text-slate-500">— {detail.summary}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {proposal.result?.message ? (
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <Check className="h-3.5 w-3.5" />
          {proposal.result.message}
        </p>
      ) : null}
      {proposal.result?.failures && proposal.result.failures.length > 0 ? (
        <div className="mt-2 rounded-lg border border-amber-300 bg-amber-100/60 p-2 text-xs text-amber-900">
          <p className="font-bold">Ajustes reportados ({proposal.result.failures.length}):</p>
          <ul className="mt-1 list-disc pl-4 space-y-0.5">
            {proposal.result.failures.map((fail, i) => (
              <li key={i}>
                <span className="font-semibold">#{fail.index + 1}</span> {fail.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {proposal.result?.error ? (
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
          <AlertCircle className="h-3.5 w-3.5" />
          {proposal.result.error}
        </p>
      ) : null}

      {pending ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={onApply} disabled={busy}>
            {busy
              ? "Aplicando…"
              : described.details.length > 1
                ? `Aplicar ${described.details.length} cambios`
                : "Aplicar cambio"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-slate-500 hover:bg-white"
            onClick={onReject}
            disabled={busy}
          >
            Descartar
          </Button>
        </div>
      ) : null}

      <details className="group mt-2">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs font-bold text-brand-blue">
          <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" />
          Ver detalle técnico
        </summary>
        <pre className="mt-2 max-h-64 max-w-full overflow-auto rounded-xl bg-white/80 p-3 text-[11px] text-slate-600">
          {JSON.stringify(proposal.payload, null, 2)}
        </pre>
      </details>
    </div>
  );
}

export function AgentChat({
  threadId: initialThreadId,
  initialMessages,
  agentProviders = [],
}: {
  threadId: string | null;
  initialMessages: AgentChatMessage[];
  agentProviders?: AgentProviderOption[];
}) {
  const router = useRouter();
  const [threadId, setThreadId] = useState(initialThreadId);
  const [messages, setMessages] = useState<AgentChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [busyProposalId, setBusyProposalId] = useState<string | null>(null);
  const [providerId, setProviderId] = useState(agentProviders[0]?.configId ?? "");
  const [modelId, setModelId] = useState(agentProviders[0]?.defaultModelId ?? "");

  const selectedProvider = agentProviders.find((p) => p.configId === providerId) ?? agentProviders[0];
  const currentModel = selectedProvider?.modelIds.includes(modelId)
    ? modelId
    : selectedProvider?.defaultModelId ?? selectedProvider?.modelIds[0] ?? "";

  function handleProviderChange(value: string) {
    setProviderId(value);
    const next = agentProviders.find((p) => p.configId === value);
    setModelId(next?.defaultModelId ?? next?.modelIds[0] ?? "");
  }

  async function send(raw?: string) {
    const text = (raw ?? input).trim();
    if (!text || pending) return;

    setInput("");
    setPending(true);

    const localUserMessage: AgentChatMessage = {
      ...localMessageMeta("local"),
      role: "USER",
      content: text,
      proposal: null,
    };
    setMessages((current) => [...current, localUserMessage]);

    try {
      const response = await fetch("/api/admin/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threadId: threadId ?? undefined,
          message: text,
          providerId: providerId || undefined,
          modelId: currentModel || undefined,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as Partial<AgentTurnResponse> & {
        error?: string;
      };

      if (!response.ok || !data.message || !data.thread) {
        throw new Error(data.error ?? "El agente no está disponible.");
      }

      setMessages((current) => [...current, data.message as AgentChatMessage]);
      setPending(false);

      if (!threadId) {
        setThreadId(data.thread.id);
        router.replace(`/admin/agente?hilo=${data.thread.id}`);
      } else {
        router.refresh();
      }
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : "No pudimos contactar al agente.";
      setMessages((current) => [
        ...current,
        {
          ...localMessageMeta("error"),
          role: "ASSISTANT",
          content: message,
          proposal: null,
          error: true,
        },
      ]);
      setPending(false);
    }
  }

  async function decide(proposalId: string, decision: "apply" | "reject") {
    if (busyProposalId) return;
    setBusyProposalId(proposalId);

    try {
      const formData = new FormData();
      formData.set("proposalId", proposalId);
      const result =
        decision === "apply"
          ? await applyProposalAction(formData)
          : await rejectProposalAction(formData);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      setMessages((current) =>
        current.map((message) =>
          message.proposal?.id === proposalId
            ? {
                ...message,
                proposal: {
                  ...message.proposal,
                  status: decision === "apply" ? "APPLIED" : "REJECTED",
                  result: result.message ? { message: result.message } : null,
                },
              }
            : message,
        ),
      );
      toast.success(
        result.message ?? (decision === "apply" ? "Cambio aplicado." : "Propuesta descartada."),
      );
      router.refresh();
    } finally {
      setBusyProposalId(null);
    }
  }

  const scrollKey = `${messages.length}-${messages[messages.length - 1]?.content ?? ""}-${pending}`;

  return (
    <ChatPanel
      className="h-[calc(100dvh-15rem)] min-h-[460px] max-h-[780px]"
      header={
        <>
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-blue/10 text-brand-blue">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-brand-navy">Agente administrativo</p>
              <p className="truncate text-[11px] text-slate-400">
                Consulta datos o propone cambios; tú los confirmas.
              </p>
            </div>
          </div>
          {messages.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/admin/agente?hilo=nueva")}
            >
              Nueva conversación
            </Button>
          ) : null}
        </>
      }
    >
      <ChatThread
        scrollKey={scrollKey}
        empty={
          <ChatEmptyState
            icon={<Sparkles className="h-5 w-5 sm:h-6 sm:w-6" />}
            title="Pregunta o pide un cambio"
            description="Puedes consultar productos, stock y descripciones, o pedir cambios. Cuando corresponda, el agente arma una propuesta que revisas antes de aplicar."
          >
            <div className="grid gap-2 sm:grid-cols-2">
              {examples.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => void send(example)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-[11px] font-semibold leading-5 text-slate-600 transition hover:border-brand-blue hover:text-brand-blue sm:text-xs"
                >
                  {example}
                </button>
              ))}
            </div>
          </ChatEmptyState>
        }
      >
        {messages.map((message) => {
          const proposal = message.proposal;
          return (
            <ChatBubble
              key={message.id}
              role={message.role}
              className={
                message.error
                  ? "border border-red-200 bg-red-50 text-red-700 shadow-none"
                  : message.role === "ASSISTANT" && proposal
                    ? "w-full max-w-full sm:max-w-[92%]"
                    : undefined
              }
            >
              <div className="whitespace-pre-wrap">{message.content}</div>
              {proposal ? (
                <ProposalCard
                  proposal={proposal}
                  busy={busyProposalId === proposal.id}
                  onApply={() => void decide(proposal.id, "apply")}
                  onReject={() => void decide(proposal.id, "reject")}
                />
              ) : null}
            </ChatBubble>
          );
        })}
        {pending ? (
          <ChatBubble role="ASSISTANT" pending>
            <span />
          </ChatBubble>
        ) : null}
      </ChatThread>

      <ChatComposer
        value={input}
        onChange={setInput}
        onSubmit={() => void send()}
        pending={pending}
        disabled={agentProviders.length === 0}
        placeholder="Ej.: ¿qué productos tienen stock bajo?"
        submitLabel="Enviar pedido"
        toolbar={
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {agentProviders.length > 0 ? (
              <>
                <select
                  value={providerId}
                  onChange={(event) => handleProviderChange(event.target.value)}
                  aria-label="Proveedor de agente"
                  className="h-9 min-w-0 max-w-[190px] flex-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-600 outline-none focus:border-brand-blue sm:flex-none"
                >
                  {agentProviders.map((provider) => (
                    <option key={provider.configId} value={provider.configId}>
                      {provider.label} · {provider.provider}
                    </option>
                  ))}
                </select>
                <select
                  value={currentModel}
                  onChange={(event) => setModelId(event.target.value)}
                  aria-label="Modelo de texto"
                  className="h-9 min-w-0 max-w-[190px] flex-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-600 outline-none focus:border-brand-blue sm:flex-none"
                >
                  {selectedProvider?.modelIds.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <p className="text-[11px] font-semibold text-amber-700">
                Configura un modelo de texto en{" "}
                <a href="/admin/ia" className="underline">
                  Proveedores IA
                </a>
                .
              </p>
            )}
          </div>
        }
        hint={
          <span className="inline-flex items-center gap-1.5">
            <RotateCcw className="h-3 w-3" />
            El agente no aplica nada solo: cada propuesta se confirma en la tarjeta.
          </span>
        }
      />
    </ChatPanel>
  );
}
