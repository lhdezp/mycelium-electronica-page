import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";

export type PublicSettings = {
  businessName: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  about: string | null;
  whatsapp: string;
  email: string;
  facebookUrl: string;
  instagramUrl: string | null;
  phone: string | null;
  address: string | null;
  hours: string | null;
  /** Vector logo used across the site (falls back to the raster logo). */
  logoUrl: string;
  /** Raster logo for SVG-incompatible surfaces; null when none was uploaded. */
  logoPngUrl: string | null;
  /** Primary display currency. The database always stores CUP cents. */
  currency: string;
  /** CUP per 1 USD, used to show the optional USD equivalent. */
  exchangeRateCupPerUsd: number;
  showUsdPrices: boolean;
  timezone: string;
  aiEnabled: boolean;
};

const fallback: PublicSettings = {
  businessName: "Mycelium Electrónica",
  tagline: "Tecnología que resuelve.",
  heroTitle: "Reparación y mantenimiento de PC y laptops",
  heroSubtitle: "Diagnóstico preciso, soluciones reales. Tu equipo, en buenas manos.",
  about: null,
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "",
  email: process.env.BUSINESS_EMAIL ?? "hola@myceliumelectronica.com",
  facebookUrl: process.env.FACEBOOK_URL ?? "",
  instagramUrl: null,
  phone: null,
  address: null,
  hours: null,
  logoUrl: "/logo.svg",
  logoPngUrl: null,
  currency: "CUP",
  exchangeRateCupPerUsd: Number(process.env.NEXT_PUBLIC_CUP_PER_USD ?? 1) || 1,
  showUsdPrices: true,
  timezone: "America/Argentina/Buenos_Aires",
  aiEnabled: false,
};

/** Reads the singleton settings once per request (layout + metadata share it). */
export const getSettings = cache(async (): Promise<PublicSettings> => {
  let settings: Awaited<ReturnType<typeof db.businessSettings.findUnique>>;
  try {
    settings = await db.businessSettings.findUnique({
      where: { id: "singleton" },
    });
  } catch {
    return fallback;
  }

  if (!settings) return fallback;

  return {
    businessName: settings.businessName,
    tagline: settings.tagline,
    heroTitle: settings.heroTitle,
    heroSubtitle: settings.heroSubtitle,
    about: settings.about,
    whatsapp: settings.whatsapp ?? fallback.whatsapp,
    email: settings.email ?? fallback.email,
    facebookUrl: settings.facebookUrl ?? fallback.facebookUrl,
    instagramUrl: settings.instagramUrl,
    phone: settings.phone,
    address: settings.address,
    hours: settings.hours,
    logoUrl: settings.logoUrl ?? settings.logoPngUrl ?? fallback.logoUrl,
    logoPngUrl: settings.logoPngUrl,
    currency: settings.currency,
    exchangeRateCupPerUsd: settings.exchangeRateCupPerUsd,
    showUsdPrices: settings.showUsdPrices,
    timezone: settings.timezone,
    aiEnabled: settings.aiEnabled,
  };
});
