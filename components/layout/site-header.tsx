"use client";

import Image from "next/image";
import Link from "next/link";
import { Menu, MessageCircle, ShoppingBag, X } from "lucide-react";
import { useState } from "react";
import { useCartStore } from "@/stores/cart";
import { useUIStore } from "@/stores/ui";
import { cn } from "@/lib/utils";
import type { ChromeSettings } from "@/components/layout/site-chrome";
import { SessionLink, usePublicSession } from "@/components/layout/session-link";

const links = [
  { href: "/#catalogo", label: "Catálogo" },
  { href: "/#servicios", label: "Servicios" },
  { href: "/#nosotros", label: "Nosotros" },
  { href: "/#contacto", label: "Contacto" },
];

export function SiteHeader({ settings }: { settings: ChromeSettings }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const openCart = useUIStore((state) => state.openCart);
  const count = useCartStore((state) =>
    state.items.reduce((total, item) => total + item.quantity, 0),
  );
  const sessionState = usePublicSession();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex min-w-0 items-center gap-3" aria-label="Inicio">
          <Image
            src={settings.logoUrl}
            alt={settings.businessName}
            width={52}
            height={52}
            unoptimized
            className="h-11 w-11 shrink-0"
            priority
          />
          <span className="min-w-0">
            <span className="block truncate text-base font-extrabold tracking-tight text-brand-navy sm:text-lg">
              {settings.businessName}
            </span>
            <span className="hidden text-xs font-medium text-slate-500 sm:block">
              {settings.tagline}
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Navegación principal">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm font-semibold text-slate-600 transition-colors hover:text-brand-blue"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <a
            href={`https://wa.me/${settings.whatsapp.replace(/\D/g, "")}`}
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-2 rounded-full bg-brand-green px-4 py-2.5 text-sm font-bold text-brand-navy transition hover:bg-[#6fc44d] sm:flex"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp
          </a>
          <SessionLink state={sessionState} />
          <button
            type="button"
            onClick={openCart}
            className="relative rounded-full border border-slate-200 bg-white p-2.5 text-brand-navy transition hover:border-brand-blue hover:text-brand-blue"
            aria-label="Abrir carrito"
          >
            <ShoppingBag className="h-5 w-5" />
            {count > 0 ? (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-blue px-1 text-[10px] font-bold text-white">
                {count > 99 ? "99+" : count}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            className="rounded-full border border-slate-200 p-2.5 text-brand-navy lg:hidden"
            aria-label="Abrir menú"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <div className={cn("border-t border-slate-100 bg-white lg:hidden", mobileOpen ? "block" : "hidden")}>
        <nav className="mx-auto grid max-w-7xl gap-1 px-4 py-3" aria-label="Navegación móvil">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-brand-mist"
            >
              {link.label}
            </Link>
          ))}
          <SessionLink
            state={sessionState}
            variant="mobile"
            onNavigate={() => setMobileOpen(false)}
            className="mt-2"
          />
          <a
            href={`https://wa.me/${settings.whatsapp.replace(/\D/g, "")}`}
            target="_blank"
            rel="noreferrer"
            className="mt-2 flex items-center justify-center gap-2 rounded-lg bg-brand-green px-3 py-3 text-sm font-bold text-brand-navy"
          >
            <MessageCircle className="h-4 w-4" />
            Escribir por WhatsApp
          </a>
        </nav>
      </div>
    </header>
  );
}
