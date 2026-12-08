import Link from "next/link";
import { CloudOff, RefreshCw } from "lucide-react";
import { OfflineCatalog } from "@/components/offline/offline-catalog";

export const metadata = { title: "Sin conexión" };

export default function OfflinePage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <div className="flex flex-col items-center text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-mist text-brand-blue">
          <CloudOff className="h-9 w-9" />
        </div>
        <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-brand-navy">
          Estás sin conexión
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-slate-500">
          Este es el catálogo que guardamos en tu dispositivo. Si eres del equipo, tus cambios de
          inventario y ventas quedan en cola y se sincronizan al reconectar.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-green px-5 text-sm font-bold text-brand-navy"
          >
            <RefreshCw className="h-4 w-4" />
            Reintentar
          </Link>
          <Link
            href="/admin/offline"
            className="inline-flex h-11 items-center rounded-full border border-slate-200 px-5 text-sm font-bold text-brand-navy"
          >
            Ir a modo offline
          </Link>
        </div>
      </div>

      <OfflineCatalog />
    </div>
  );
}
