import Link from "next/link";
import { Compass } from "lucide-react";

export const metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 py-20 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-mist text-brand-blue">
        <Compass className="h-9 w-9" />
      </div>
      <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-brand-blue">Error 404</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-brand-navy">
        No encontramos esa página
      </h1>
      <p className="mt-3 text-sm leading-6 text-slate-500">
        El producto, servicio o sección que buscás puede haber cambiado de nombre.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex h-11 items-center rounded-full bg-brand-green px-5 text-sm font-bold text-brand-navy"
      >
        Volver al catálogo
      </Link>
    </div>
  );
}
