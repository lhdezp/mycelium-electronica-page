import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { DEFAULT_BRANDING, normalizeHexColor } from "@/lib/branding";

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
  /** Short display name (PWA, admin shell); derived from businessName. */
  shortName: string;
  /** One-line description of what the business does; null when unset. */
  businessDescription: string | null;
  /** Brand hashtag without "#"; derived from businessName when unset. */
  defaultHashtag: string;
  /** Hero bullet list, parsed to at most four entries; empty hides it. */
  heroBulletins: string[];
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
  /** Brand palette exposed to the mobile app (hex colors). */
  brandPrimary: string;
  brandAccent: string;
  brandNavy: string;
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
  shortName: deriveShortName("Mycelium Electrónica"),
  businessDescription: null,
  defaultHashtag: deriveHashtag("Mycelium Electrónica"),
  heroBulletins: [],
  logoUrl: "/logo.svg",
  logoPngUrl: null,
  currency: "CUP",
  exchangeRateCupPerUsd: Number(process.env.NEXT_PUBLIC_CUP_PER_USD ?? 1) || 1,
  showUsdPrices: true,
  timezone: "America/Argentina/Buenos_Aires",
  aiEnabled: false,
  brandPrimary: DEFAULT_BRANDING.primary,
  brandAccent: DEFAULT_BRANDING.accent,
  brandNavy: DEFAULT_BRANDING.navy,
};

/** Parses the newline-separated hero bullet list, capping it at four entries. */
function parseHeroBulletins(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 4);
}

/** A short display name for PWA / admin chrome, derived from the business name. */
function deriveShortName(businessName: string): string {
  const trimmed = businessName.trim();
  if (trimmed.length <= 12) return trimmed;
  const firstWord = trimmed.split(/\s+/)[0];
  if (firstWord.length > 0 && firstWord.length <= 12) return firstWord;
  return trimmed.slice(0, 12).trim();
}

/** A brand hashtag without the "#", derived from the business name. */
function deriveHashtag(businessName: string): string {
  const stripped = businessName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, "");
  if (!stripped) return "";
  return stripped.charAt(0).toUpperCase() + stripped.slice(1);
}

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
    shortName: settings.shortName?.trim() || deriveShortName(settings.businessName),
    businessDescription: settings.businessDescription,
    defaultHashtag:
      settings.defaultHashtag?.trim().replace(/^#/, "") ||
      deriveHashtag(settings.businessName),
    heroBulletins: parseHeroBulletins(settings.heroBulletins),
    logoUrl: settings.logoUrl ?? settings.logoPngUrl ?? fallback.logoUrl,
    logoPngUrl: settings.logoPngUrl,
    currency: settings.currency,
    exchangeRateCupPerUsd: settings.exchangeRateCupPerUsd,
    showUsdPrices: settings.showUsdPrices,
    timezone: settings.timezone,
    aiEnabled: settings.aiEnabled,
    brandPrimary: normalizeHexColor(settings.brandPrimary, DEFAULT_BRANDING.primary),
    brandAccent: normalizeHexColor(settings.brandAccent, DEFAULT_BRANDING.accent),
    brandNavy: normalizeHexColor(settings.brandNavy, DEFAULT_BRANDING.navy),
  };
});

export { parseHeroBulletins, deriveShortName, deriveHashtag };
