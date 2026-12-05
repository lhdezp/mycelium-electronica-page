import Link from "next/link";
import { Clock, Facebook, Instagram, Mail, MapPin, MessageCircle, Wrench } from "lucide-react";
import type { ChromeSettings } from "@/components/layout/site-chrome";

export function SiteFooter({ settings }: { settings: ChromeSettings }) {
  return (
    <footer id="contacto" className="bg-brand-navy text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.2fr_0.8fr_0.8fr] lg:px-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-green">
            {settings.tagline}
          </p>
          <h2 className="mt-3 max-w-md text-3xl font-extrabold tracking-tight">
            {settings.businessName}
          </h2>
          <p className="mt-4 max-w-md text-sm leading-7 text-slate-300">
            Diagnóstico preciso, soluciones reales. Reparación, mantenimiento y componentes con
            atención cercana.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={`https://wa.me/${settings.whatsapp.replace(/\D/g, "")}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-brand-green px-5 py-3 text-sm font-bold text-brand-navy transition hover:bg-[#6fc44d]"
            >
              <MessageCircle className="h-4 w-4" />
              Consultar por WhatsApp
            </a>
            <Link
              href="/#catalogo"
              className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-sm font-bold text-white transition hover:border-brand-blue hover:text-brand-blue"
            >
              Ver catálogo
            </Link>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-bold uppercase tracking-[0.18em] text-slate-400">
            Contacto
          </h3>
          <ul className="mt-4 space-y-3 text-sm text-slate-300">
            <li className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-green" />
              {settings.address ?? "Buenos Aires, Argentina"}
            </li>
            <li className="flex items-start gap-3">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-green" />
              {settings.hours ?? "Lunes a viernes de 9 a 18 h"}
            </li>
            <li className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-brand-green" />
              <a href={`mailto:${settings.email}`} className="hover:text-brand-green">
                {settings.email}
              </a>
            </li>
            <li className="flex items-start gap-3">
              <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-brand-green" />
              Taller de electrónica y servicio técnico
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-bold uppercase tracking-[0.18em] text-slate-400">
            Seguinos
          </h3>
          <div className="mt-4 flex gap-3">
            {settings.facebookUrl ? (
              <a
                href={settings.facebookUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-white/15 p-3 text-slate-300 transition hover:border-brand-green hover:text-brand-green"
                aria-label="Facebook"
              >
                <Facebook className="h-4 w-4" />
              </a>
            ) : null}
            {settings.instagramUrl ? (
              <a
                href={settings.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-white/15 p-3 text-slate-300 transition hover:border-brand-green hover:text-brand-green"
                aria-label="Instagram"
              >
                <Instagram className="h-4 w-4" />
              </a>
            ) : null}
          </div>
          <p className="mt-6 text-xs leading-6 text-slate-400">
            Los precios del catálogo pueden actualizarse. Confirmá disponibilidad y presupuesto
            final por WhatsApp.
          </p>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} {settings.businessName}. Todos los derechos reservados.</p>
          <Link href="/login" className="hover:text-brand-green">
            Acceso administración
          </Link>
        </div>
      </div>
    </footer>
  );
}
