"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type Summary = { created: number; updated: number; skipped: number; errors: string[] };

export function CatalogImportForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.namedItem("file") as HTMLInputElement | null;
    if (!input?.files?.[0]) return;

    setLoading(true);
    setError(null);
    setSummary(null);

    try {
      const body = new FormData();
      body.set("file", input.files[0]);
      const response = await fetch("/api/admin/catalog/import", { method: "POST", body });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "No pudimos importar el archivo.");
      } else {
        setSummary(data);
        form.reset();
        router.refresh();
      }
    } catch {
      setError("Error de red al importar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-extrabold text-brand-navy">Importar catálogo (XLSX)</h2>
      <p className="mt-1 text-xs leading-5 text-slate-500">
        Usa la plantilla exportada como base. Se actualizan los ítems por SKU y se crean los nuevos.
        Las categorías que no existan se crean automáticamente.
      </p>
      <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <input
            type="file"
            name="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            required
            className="block w-full min-w-0 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-mist file:px-3 file:py-2 file:text-xs file:font-bold file:text-brand-blue"
          />
        </div>
        <Button type="submit" size="sm" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
          Importar
        </Button>
      </form>

      {summary ? (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          <p>
            Creados: {summary.created} · Actualizados: {summary.updated} · Omitidos:{" "}
            {summary.skipped}
          </p>
          {summary.errors.length > 0 ? (
            <ul className="mt-1 list-disc break-words pl-4">
              {summary.errors.slice(0, 5).map((entry) => (
                <li key={entry}>{entry}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
