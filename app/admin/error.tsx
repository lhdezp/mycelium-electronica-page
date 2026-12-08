"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="rounded-2xl border border-red-200 bg-white p-8 text-center">
      <h2 className="text-lg font-extrabold text-brand-navy">No pudimos cargar el panel</h2>
      <p className="mt-2 text-sm text-slate-500">
        Revisa tu conexión o vuelve a intentarlo. Si el problema sigue, avisa al administrador.
      </p>
      <div className="mt-4 flex justify-center">
        <Button onClick={reset}>Reintentar</Button>
      </div>
    </div>
  );
}
