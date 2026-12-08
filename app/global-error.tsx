"use client";

import { useEffect } from "react";

export default function GlobalError({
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
    <html lang="es-419">
      <body className="flex min-h-screen items-center justify-center bg-white px-4 text-center">
        <main className="max-w-xl space-y-4">
          <h1 className="text-2xl font-extrabold text-slate-900">Error inesperado</h1>
          <p className="text-sm text-slate-500">
            La aplicación tuvo un problema. Recarga la página para continuar.
          </p>
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center rounded-xl bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700"
          >
            Reintentar
          </button>
        </main>
      </body>
    </html>
  );
}
