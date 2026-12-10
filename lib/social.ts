import "server-only";
import { generateText } from "ai";
import { db } from "@/lib/db";
import { resolveProvider } from "@/lib/ai/provider";
import { formatSocialPost, type SocialFormatItem } from "@/lib/social-format";
import type { SocialNetwork } from "@/lib/social-presets";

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
    db.businessSettings.findUnique({ where: { id: "singleton" } }),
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
      input.header?.trim() ||
      `${settings?.businessName ?? "Mycelium Electrónica"} | ${
        settings?.tagline ?? "Tecnología que resuelve."
      }`,
    footer:
      input.footer?.trim() ||
      `Consulta disponibilidad por WhatsApp: ${settings?.whatsapp ?? ""}`,
    extraHashtags: input.extraHashtags,
    currency: input.currency ?? settings?.currency ?? "CUP",
    cupPerUsd: input.cupPerUsd ?? settings?.exchangeRateCupPerUsd ?? 1,
    showUsd: input.showUsd ?? settings?.showUsdPrices ?? true,
  });

  if (!input.aiPolish) return base;

  const provider = await resolveProvider().catch(() => null);
  if (!provider) return base;

  try {
    const { text } = await generateText({
      model: provider.model,
      system: [
        "Eres el responsable de redes sociales de Mycelium Electrónica, taller de electrónica.",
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
