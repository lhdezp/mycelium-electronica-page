import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/auth";
import { getSettings } from "@/lib/settings";
import { LoginForm } from "@/components/auth/login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Acceso administración",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const session = await auth();
  if (session?.user) redirect("/admin");

  const [{ callbackUrl }, settings] = await Promise.all([searchParams, getSettings()]);

  return (
    <div className="flex min-h-screen flex-col bg-brand-navy lg:flex-row">
      <div className="relative hidden flex-1 overflow-hidden lg:block">
        <div className="circuit-grid absolute inset-0 opacity-60" aria-hidden="true" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(3,135,209,0.35),transparent_45%),radial-gradient(circle_at_80%_75%,rgba(129,207,95,0.22),transparent_40%)]" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <Image
              src={settings.logoUrl}
              alt={settings.businessName}
              width={56}
              height={56}
              unoptimized
              className="h-12 w-12"
              priority
            />
            <span className="text-lg font-extrabold">{settings.businessName}</span>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-brand-green">
              Panel interno
            </p>
            <h1 className="mt-4 max-w-md text-4xl font-extrabold leading-tight">
              Catálogo, ventas e inventario en un solo lugar.
            </h1>
            <p className="mt-4 max-w-sm text-sm leading-7 text-slate-300">
              Acceso restringido al equipo del negocio. Cada usuario ve y modifica solo lo que tiene
              permitido.
            </p>
          </div>
          <p className="text-xs text-slate-400">
            © {new Date().getFullYear()} {settings.businessName}
          </p>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center bg-white px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-brand-blue"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al catálogo
          </Link>

          <div className="mt-8 flex items-center gap-3 lg:hidden">
            <Image
              src={settings.logoUrl}
              alt={settings.businessName}
              width={44}
              height={44}
              unoptimized
              className="h-11 w-11"
            />
            <span className="text-base font-extrabold text-brand-navy">
              {settings.businessName}
            </span>
          </div>

          <h2 className="mt-6 text-2xl font-extrabold tracking-tight text-brand-navy">
            Acceso administración
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Ingresa con el usuario que te asignó un administrador.
          </p>

          <div className="mt-8">
            <LoginForm callbackUrl={callbackUrl ?? "/admin"} />
          </div>

          <p className="mt-6 text-center text-[11px] leading-5 text-slate-400">
            ¿Olvidaste tu contraseña? Pídele a un administrador que la restablezca desde el panel de
            usuarios.
          </p>
        </div>
      </div>
    </div>
  );
}
