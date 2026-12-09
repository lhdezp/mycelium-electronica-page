"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const examples = [
  "Sube el precio del SSD NVMe 1 TB a $135.000",
  "Crea una categoría llamada Fuentes y muévela al final",
  "Aplica 10% de descuento a los servicios de diagnóstico",
  "Actualiza el WhatsApp del negocio a 5491123456789",
  "Fija el stock del cargador universal en 12 unidades en Sede Central",
];

export function AgentComposer() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prompt.trim() || loading) return;
    setLoading(true);

    try {
      const response = await fetch("/api/admin/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error(data.error ?? "El agente no está disponible.");
        return;
      }

      setPrompt("");
      toast.success(`Propuesta generada: ${data.proposal.summary}. Revísala abajo y confirma.`);
      router.refresh();
    } catch {
      toast.error("No pudimos contactar al agente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-2xl border border-brand-blue/20 bg-white p-5">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-brand-blue" />
        <h2 className="text-sm font-extrabold text-brand-navy">Pídele un cambio al agente</h2>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        El agente no aplica nada solo: genera una propuesta que tú confirmas.
      </p>

      <form onSubmit={onSubmit} className="mt-4 space-y-3">
        <Textarea
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          rows={3}
          placeholder="Ej: sube el precio del diagnóstico a $18.000 y avísame..."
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
    </div>
  );
}
