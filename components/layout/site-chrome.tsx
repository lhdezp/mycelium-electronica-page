"use client";

import { usePathname } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { ChatWidget } from "@/components/chat/chat-widget";
import { PwaRegister } from "@/components/pwa/pwa-register";
import { CatalogCache } from "@/components/offline/catalog-cache";
import { CurrencyProvider } from "@/components/currency/currency-provider";

export type ChromeSettings = {
  businessName: string;
  /** Short display name for compact surfaces (chat, PWA). */
  shortName: string;
  tagline: string;
  whatsapp: string;
  email: string;
  facebookUrl: string;
  instagramUrl: string | null;
  address: string | null;
  hours: string | null;
  /** Logo shown in the header; may be an SVG (render with `unoptimized`). */
  logoUrl: string;
  aiEnabled: boolean;
  currency: string;
  exchangeRateCupPerUsd: number;
  showUsdPrices: boolean;
};

export function SiteChrome({
  children,
  settings,
}: {
  children: React.ReactNode;
  settings: ChromeSettings;
}) {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const isLogin = pathname.startsWith("/login");

  if (isAdmin || isLogin) {
    return <>{children}</>;
  }

  return (
    <CurrencyProvider
      value={{
        currency: settings.currency,
        cupPerUsd: settings.exchangeRateCupPerUsd,
        showUsd: settings.showUsdPrices,
      }}
    >
      <div className="flex min-h-screen flex-col">
        <SiteHeader settings={settings} />
        <main className="flex-1">{children}</main>
        <SiteFooter settings={settings} />
        <CartDrawer />
        <ChatWidget settings={settings} />
        <PwaRegister />
        <CatalogCache />
      </div>
    </CurrencyProvider>
  );
}
