"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Loader2, Share2 } from "lucide-react";
import { generateSocialAction, type SocialState } from "@/app/admin/redes/actions";
import { formatMoney } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type Template = {
  id: string;
  name: string;
  header: string | null;
  footer: string | null;
  hashtags: string | null;
};

const initialState: SocialState = {};

export function SocialComposer({
  items,
  templates,
}: {
  items: { id: string; name: string; priceCents: number; kind: string; category: string }[];
  templates: Template[];
}) {
  const [state, formAction, pending] = useActionState(generateSocialAction, initialState);
  const [templateId, setTemplateId] = useState(templates.find((t) => t.name)?.id ?? "");
  const [header, setHeader] = useState("");
  const [footer, setFooter] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [copied, setCopied] = useState(false);

  function applyTemplate(id: string) {
    setTemplateId(id);
    const template = templates.find((entry) => entry.id === id);
    setHeader(template?.header ?? "");
    setFooter(template?.footer ?? "");
    setHashtags(template?.hashtags ?? "");
  }

  async function copy() {
    if (!state.text) return;
    await navigator.clipboard.writeText(state.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
      <form action={formAction} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <Label htmlFor="templateId">Plantilla</Label>
          <Select
            id="templateId"
            name="templateId"
            value={templateId}
            onChange={(event) => applyTemplate(event.target.value)}
          >
            <option value="">Sin plantilla</option>
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <Label>Ítems a incluir</Label>
          <div className="grid max-h-64 gap-1 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
            {items.map((item) => (
              <label
                key={item.id}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
              >
                <input type="checkbox" name="itemIds" value={item.id} className="h-3.5 w-3.5" />
                <span className="min-w-0 flex-1 truncate">
                  {item.name}
                  <span className="ml-1 text-[10px] text-slate-400">
                    {formatMoney(item.priceCents)}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <Label htmlFor="header">Encabezado</Label>
          <Input
            id="header"
            name="header"
            value={header}
            onChange={(event) => setHeader(event.target.value)}
            placeholder="Mycelium Electrónica | Tecnología que resuelve"
          />
        </div>
        <div>
          <Label htmlFor="footer">Pie</Label>
          <Textarea
            id="footer"
            name="footer"
            value={footer}
            onChange={(event) => setFooter(event.target.value)}
            rows={2}
            placeholder="Consultá por WhatsApp y coordinamos."
          />
        </div>
        <div>
          <Label htmlFor="hashtags">Hashtags extra</Label>
          <Input
            id="hashtags"
            name="hashtags"
            value={hashtags}
            onChange={(event) => setHashtags(event.target.value)}
            placeholder="#Oferta #ServicioTecnico"
          />
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-xs text-slate-600">
          <input type="checkbox" name="aiPolish" className="mt-0.5 h-4 w-4" />
          <span>
            <span className="block font-bold text-brand-navy">Pulir con IA</span>
            Mantiene precios y datos; mejora el tono. Si no hay proveedor, se usa la plantilla.
          </span>
        </label>

        {state.error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {state.error}
          </p>
        ) : null}

        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
          Generar publicación
        </Button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-24">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-brand-navy">Publicación</h2>
          {state.text ? (
            <Button type="button" size="sm" variant="outline" onClick={copy}>
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copiado" : "Copiar"}
            </Button>
          ) : null}
        </div>
        {state.text ? (
          <Textarea
            readOnly
            rows={18}
            value={state.text}
            className="mt-3 font-mono text-xs leading-6"
          />
        ) : (
          <div className="mt-3 flex min-h-64 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 text-center text-sm text-slate-400">
            <Share2 className="h-9 w-9" />
            La publicación generada aparece acá.
          </div>
        )}
      </div>
    </div>
  );
}
