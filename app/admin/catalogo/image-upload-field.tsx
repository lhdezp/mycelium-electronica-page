"use client";

import Image from "next/image";
import { useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { Input } from "@/components/ui/input";

export function ImageUploadField({ defaultValue }: { defaultValue?: string | null }) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setLoading(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch("/api/admin/upload", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "No pudimos subir la imagen.");
      } else {
        setUrl(data.url);
      }
    } catch {
      setError("Error de red al subir la imagen.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <input type="hidden" name="imageUrl" value={url} />
      <div className="flex gap-3">
        <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-brand-mist">
          {url ? (
            <Image src={url} alt="Imagen del ítem" fill sizes="112px" className="object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-slate-300">
              <ImagePlus className="h-6 w-6" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <Input
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://res.cloudinary.com/..."
          />
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-brand-blue hover:border-brand-blue">
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
              Subir a Cloudinary
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void upload(file);
                }}
              />
            </label>
            {url ? (
              <button
                type="button"
                onClick={() => setUrl("")}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-red-600"
              >
                <X className="h-3 w-3" /> Quitar
              </button>
            ) : null}
          </div>
          {error ? <p className="text-[11px] font-semibold text-red-600">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}
