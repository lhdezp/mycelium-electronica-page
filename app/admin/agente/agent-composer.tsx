"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const examples = [
  "Subí el precio del SSD NVMe 1 TB a $135.000",
  "Creá una categoría llamada Fuentes y movela al final",
  "Aplicá 10% de descuento a los servicios de diagnóstico",
  "Actualizá el WhatsApp del negocio a 5491123456789",
  "Fijá el stock del cargador universal en 12 unidades en Sede Central",
];

export function AgentComposer() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setMessage(null);

    try {
      const response = await fetch("/api/admin/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const data = await response.json();

      if (!response.ok) {
        setMessage({ tone: "error", text: data.error ?? "El agente no está disponible." });
        return;
      }

      setPrompt("");
      setMessage({
        tone: "ok",
        text: `Propuesta generada: ${data.proposal.summary}. Revisala abajo y confirmá.`,
      });
      router.refresh();
    } catch {
      setMessage({ tone: "error", text: "No pudimos contactar al agente." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-2xl border border-brand-blue/20 bg-white p-5">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-brand-blue" />
        <h2 className="text-sm font-extrabold text-brand-navy">Pedile un cambio al agente</h2>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        El agente no aplica nada solo: genera una propuesta que vos confirmás.
      </p>

      <form onSubmit={onSubmit} className="mt-4 space-y-3">
        <Textarea
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          rows={3}
          placeholder="Ej: subí el precio del diagnóstico a $18.000 y avisame..."
        />
        <div className="flex flex-wrap gap-1.5">
          {examples.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => setPrompt(example)}
              className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-brand-blue hover:text-brand-blue"
            >
              {example}
            </button>
          ))}
        </div>
        <Button type="submit" disabled={loading || !prompt.trim()}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Generar propuesta
        </Button>
      </form>

      {message ? (
        <p
          className={`mt-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
            message.tone === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
