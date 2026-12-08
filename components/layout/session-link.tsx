"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LayoutDashboard, LogIn } from "lucide-react";
import { cn } from "@/lib/utils";

export type PublicSessionState = "loading" | "authenticated" | "anonymous";

/**
 * Reads the current session from the public storefront without adding a
 * SessionProvider or making the layout dynamic. The request is client-side and
 * only used to decide whether to show "Ingresar" or "Administración".
 */
export function usePublicSession(): PublicSessionState {
  const pathname = usePathname();
  const [state, setState] = useState<PublicSessionState>("loading");

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    fetch("/api/auth/session", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((session) => {
        if (!active) return;
        setState(session?.user ? "authenticated" : "anonymous");
      })
      .catch(() => {
        if (active) setState("anonymous");
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [pathname]);

  return state;
}

export function SessionLink({
  state,
  variant = "desktop",
  onNavigate,
  className,
}: {
  state: PublicSessionState;
  variant?: "desktop" | "mobile";
  onNavigate?: () => void;
  className?: string;
}) {
  const authenticated = state === "authenticated";
  const baseClass =
    variant === "mobile"
      ? "flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-3 text-sm font-bold text-brand-navy transition hover:border-brand-blue hover:text-brand-blue"
      : "hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-brand-navy transition hover:border-brand-blue hover:text-brand-blue lg:flex";

  if (state === "loading") {
    return (
      <span
        className={cn(baseClass, "pointer-events-none opacity-60", className)}
        aria-hidden="true"
      >
        <LogIn className="h-4 w-4" />
        Ingresar
      </span>
    );
  }

  return (
    <Link
      href={authenticated ? "/admin" : "/login"}
      onClick={onNavigate}
      className={cn(baseClass, className)}
    >
      {authenticated ? (
        <LayoutDashboard className="h-4 w-4" />
      ) : (
        <LogIn className="h-4 w-4" />
      )}
      {authenticated ? "Administración" : "Ingresar"}
    </Link>
  );
}
