"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useState } from "react";
import {
  Bot,
  Boxes,
  Building2,
  ChartBar,
  CloudOff,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Package,
  Percent,
  ScrollText,
  Settings,
  Share2,
  ShoppingCart,
  Sparkles,
  Tags,
  Truck,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { clearOfflineData } from "@/lib/offline/clear";
import type { PermissionKey } from "@/lib/permissions";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: PermissionKey;
  permissions?: PermissionKey[];
  exact?: boolean;
  reload?: boolean;
};

const groups: { label: string; items: NavItem[] }[] = [
  {
    label: "Operación",
    items: [
      { href: "/admin", label: "Resumen", icon: LayoutDashboard, exact: true },
      { href: "/admin/catalogo", label: "Catálogo", icon: Package, permission: "CATALOG_READ" },
      { href: "/admin/categorias", label: "Categorías", icon: Tags, permission: "CATALOG_READ" },
      { href: "/admin/proveedores", label: "Proveedores", icon: Truck, permission: "CATALOG_READ" },
      { href: "/admin/descuentos", label: "Descuentos", icon: Percent, permission: "CATALOG_READ" },
      { href: "/admin/anuncios", label: "Anuncios", icon: Megaphone, permission: "CATALOG_WRITE" },
    ],
  },
  {
    label: "Sedes y ventas",
    items: [
      { href: "/admin/sedes", label: "Sedes", icon: Building2, permission: "LOCATIONS_MANAGE" },
      { href: "/admin/inventario", label: "Inventario", icon: Boxes, permission: "INVENTORY_READ" },
      { href: "/admin/ventas", label: "Ventas", icon: ShoppingCart, permission: "SALES_READ" },
      { href: "/admin/servicios", label: "Servicios en taller", icon: Wrench, permission: "SALES_READ" },
      { href: "/admin/offline", label: "Modo offline", icon: CloudOff, permissions: ["INVENTORY_WRITE", "SALES_WRITE"], reload: true },
      { href: "/admin/reportes", label: "Reportes", icon: ChartBar, permission: "REPORTS_READ" },
      { href: "/admin/reportes/avanzado", label: "Reportes avanzados", icon: ChartBar, permission: "REPORTS_READ" },
    ],
  },
  {
    label: "Inteligencia artificial",
    items: [
      { href: "/admin/agente", label: "Agente", icon: Bot, permission: "AI_USE" },
      { href: "/admin/imagenes", label: "Imágenes", icon: ImageIcon, permission: "IMAGES_GENERATE" },
      { href: "/admin/redes", label: "Redes", icon: Share2, permission: "SOCIAL_GENERATE" },
      { href: "/admin/ia", label: "Proveedores IA", icon: Sparkles, permission: "AI_CONFIG_MANAGE" },
    ],
  },
  {
    label: "Administración",
    items: [
      { href: "/admin/usuarios", label: "Usuarios", icon: Users, permission: "USERS_MANAGE" },
      { href: "/admin/actividad", label: "Actividad", icon: ScrollText, permission: "REPORTS_READ" },
      { href: "/admin/ajustes", label: "Ajustes", icon: Settings, permission: "SETTINGS_MANAGE" },
    ],
  },
];

export function AdminShell({
  children,
  user,
  logoUrl = "/logo.svg",
  shortName = "Administración",
}: {
  children: React.ReactNode;
  user: {
    name: string;
    username: string;
    role: "ADMIN" | "WORKER";
    permissions: string[];
  };
  logoUrl?: string;
  shortName?: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    await clearOfflineData();
    await signOut({ callbackUrl: "/login" });
  }

  const allowed = (item: NavItem) =>
    user.role === "ADMIN" ||
    (!item.permission && !item.permissions) ||
    (item.permission ? user.permissions.includes(item.permission) : false) ||
    (item.permissions?.some((permission) => user.permissions.includes(permission)) ?? false);

  const nav = (
    <nav className="space-y-6">
      {groups.map((group) => {
        const items = group.items.filter((item) => allowed(item));
        if (items.length === 0) return null;
        return (
          <div key={group.label}>
            <p className="px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
              {group.label}
            </p>
            <ul className="mt-2 space-y-1">
              {items.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                const linkClassName = cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                  active
                    ? "bg-brand-blue text-white shadow-sm"
                    : "text-slate-300 hover:bg-white/5 hover:text-white",
                );
                return (
                  <li key={item.href}>
                    {item.reload ? (
                      // Full reload on purpose: the service worker caches the
                      // offline workspace as a document so it opens without network.
                      <a href={item.href} onClick={() => setOpen(false)} className={linkClassName}>
                        <item.icon className="h-4 w-4 shrink-0" />
                        {item.label}
                      </a>
                    ) : (
                      <Link href={item.href} onClick={() => setOpen(false)} className={linkClassName}>
                        <item.icon className="h-4 w-4 shrink-0" />
                        {item.label}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#f4f7fa]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-brand-navy lg:flex">
        <div className="flex h-20 items-center gap-3 border-b border-white/10 px-5">
          <Image src={logoUrl} alt={shortName} width={40} height={40} unoptimized className="h-10 w-10" />
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-white">{shortName}</p>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-green">
              Administración
            </p>
          </div>
        </div>
        <div className="scrollbar-thin flex-1 overflow-y-auto px-3 py-5">{nav}</div>
        <div className="border-t border-white/10 p-4">
          <p className="truncate text-xs font-bold text-white">{user.name}</p>
          <p className="truncate text-[11px] text-slate-400">@{user.username}</p>
          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-slate-300 hover:border-brand-green hover:text-brand-green"
          >
            <LogOut className="h-3.5 w-3.5" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Cerrar menú"
            className="absolute inset-0 bg-brand-navy/50"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-brand-navy">
            <div className="flex h-20 items-center justify-between border-b border-white/10 px-5">
              <span className="text-sm font-extrabold text-white">{shortName}</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full p-2 text-slate-300 hover:bg-white/10"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="scrollbar-thin flex-1 overflow-y-auto px-3 py-5">{nav}</div>
            <div className="border-t border-white/10 p-4">
              <button
                type="button"
                disabled={signingOut}
                onClick={handleSignOut}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-slate-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                Cerrar sesión
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      <div className="min-w-0 lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-brand-navy lg:hidden"
              aria-label="Abrir menú"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link href="/" className="truncate text-xs font-bold text-slate-500 hover:text-brand-blue">
              Ver sitio público
            </Link>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden rounded-full bg-brand-mist px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-brand-blue sm:inline">
              {user.role === "ADMIN" ? "Administrador" : "Trabajador"}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-navy text-xs font-extrabold text-white">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
          </div>
        </header>
        <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
