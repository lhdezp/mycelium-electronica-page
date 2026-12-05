"use client";

import Image from "next/image";
import { useState } from "react";
import { ImageIcon, Loader2, Sparkles, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const presets = [
  "Fondo azul profundo con grid de circuito sutil, producto centrado, iluminación de estudio, estilo publicitario premium",
  "Escena de taller tecnológico limpio, laptop abierta, herramientas ordenadas, luz cálida, composición minimalista",
  "Composición geométrica con los colores de la marca, tipografía grande para oferta, estética moderna",
];

export function ImageGenerator() {
  const [prompt, setPrompt] = useState("");
  const [reference, setReference] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || prompt.trim().length < 8) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const body = new FormData();
      body.set("prompt", prompt);
      if (reference) body.set("reference", reference);

      const response = await fetch("/api/admin/images/generate", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "No pudimos generar la imagen.");
      } else {
        setResult(data.url);
      }
    } catch {
      setError("Error de red al generar la imagen.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-start">
      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <Label htmlFor="prompt">Descripción de la imagen</Label>
          <Textarea
            id="prompt"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            rows={5}
            placeholder="Ej: imagen promocional cuadrada para SSD NVMe, fondo azul de marca..."
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setPrompt(preset)}
              className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-brand-blue hover:text-brand-blue"
            >
              {preset.slice(0, 44)}…
            </button>
          ))}
        </div>

        <div>
          <Label htmlFor="reference">Imagen guía (opcional)</Label>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-3 text-xs text-slate-500 hover:border-brand-blue">
            <Upload className="h-4 w-4 text-brand-blue" />
            {reference ? reference.name : "Subí una referencia para mantener el estilo"}
            <input
              id="reference"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => setReference(event.target.files?.[0] ?? null)}
            />
          </label>
        </div>

        {error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {error}
          </p>
        ) : null}

        <Button type="submit" disabled={loading || prompt.trim().length < 8}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          Generar imagen
        </Button>
        <p className="text-[11px] leading-5 text-slate-400">
          La imagen se sube a Cloudinary y queda disponible para el catálogo o redes. Requiere clave
          de OpenAI configurada.
        </p>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-extrabold text-brand-navy">Resultado</h2>
        {result ? (
          <div className="mt-4 space-y-3">
            <div className="relative aspect-square overflow-hidden rounded-2xl border border-slate-200 bg-brand-mist">
              <Image src={result} alt="Imagen generada" fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
            </div>
            <a
              href={result}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center rounded-xl bg-brand-navy px-4 text-sm font-bold text-white hover:bg-brand-blue"
            >
              Abrir en Cloudinary
            </a>
          </div>
        ) : (
          <div className="mt-4 flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 py-20 text-center text-sm text-slate-400">
            <ImageIcon className="h-10 w-10" />
            La imagen generada va a aparecer acá.
          </div>
        )}
      </div>
    </div>
  );
}
