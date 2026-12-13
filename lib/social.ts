import "server-only";
import { generateText } from "ai";
import { db } from "@/lib/db";
import { resolveProvider } from "@/lib/ai/provider";
import { formatSocialPost, type SocialFormatItem } from "@/lib/social-format";
import type { SocialNetwork } from "@/lib/social-presets";
import { getSettings } from "@/lib/settings";

export type SocialPostInput = {
  itemIds: string[];
  network: SocialNetwork;
  header?: string;
  footer?: string;
  extraHashtags?: string[];
  aiPolish?: boolean;
  currency?: string;
  cupPerUsd?: number;
  showUsd?: boolean;
};

export async function buildSocialPost(input: SocialPostInput) {
  const [items, settings] = await Promise.all([
    db.catalogItem.findMany({
      where: { id: { in: input.itemIds }, isActive: true },
      include: { category: true },
    }),
    getSettings(),
  ]);

  const formattedItems: SocialFormatItem[] = items.map((item) => ({
    name: item.name,
    price: Number(item.price),
    kind: item.kind,
    category: item.category?.name ?? "Sin categoría",
  }));

  const base = formatSocialPost({
    items: formattedItems,
    network: input.network,
    header:
      input.header?.trim() || `${settings.businessName} | ${settings.tagline}`,
    footer:
      input.footer?.trim() ||
      `Consulta disponibilidad por WhatsApp: ${settings.whatsapp}`,
    extraHashtags: input.extraHashtags,
    brandHashtag: settings.defaultHashtag,
    currency: input.currency ?? settings.currency,
    cupPerUsd: input.cupPerUsd ?? settings.exchangeRateCupPerUsd,
    showUsd: input.showUsd ?? settings.showUsdPrices,
  });

  if (!input.aiPolish) return base;

  const provider = await resolveProvider().catch(() => null);
  if (!provider) return base;

  const businessName = settings.businessName;
  const descriptor = settings.businessDescription
    ? `, ${settings.businessDescription}`
    : "";

  try {
    const { text } = await generateText({
      model: provider.model,
      system: [
        `Eres el responsable de redes sociales de ${businessName}${descriptor}.`,
        "Reescribe la publicación para redes manteniendo EXACTAMENTE los precios, nombres de productos y datos de contacto.",
        "Respeta el formato de la red social indicada por el usuario (negritas, saltos de línea).",
        "Tono cercano, profesional, sin exageraciones ni promesas falsas. Máximo 900 caracteres.",
        "Devuelve solo el texto final, sin explicaciones.",
      ].join(" "),
      prompt: `Red: ${input.network}\n\n${base}`,
      temperature: 0.6,
      maxOutputTokens: 500,
    });
    return text.trim() || base;
  } catch {
    return base;
  }
}
