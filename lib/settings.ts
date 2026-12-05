import "server-only";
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
  currency: string;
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
  currency: "ARS",
  timezone: "America/Argentina/Buenos_Aires",
  aiEnabled: false,
};

export async function getSettings(): Promise<PublicSettings> {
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
    currency: settings.currency,
    timezone: settings.timezone,
    aiEnabled: settings.aiEnabled,
  };
}
