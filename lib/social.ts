import "server-only";
import { generateText } from "ai";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { resolveProvider } from "@/lib/ai/provider";
import { slugify } from "@/lib/utils";

export type SocialPostInput = {
  itemIds: string[];
  header?: string;
  footer?: string;
  extraHashtags?: string[];
  templateId?: string | null;
  aiPolish?: boolean;
  currency?: string;
};

function categoryHashtag(name: string) {
  const clean = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1).toLowerCase())
    .join("");
  return clean ? `#${clean}` : "";
}

export async function buildSocialPost(input: SocialPostInput) {
  const [items, settings, template] = await Promise.all([
    db.catalogItem.findMany({
      where: { id: { in: input.itemIds }, isActive: true },
      include: { category: true },
    }),
    db.businessSettings.findUnique({ where: { id: "singleton" } }),
    input.templateId
      ? db.socialTemplate.findUnique({ where: { id: input.templateId } })
      : db.socialTemplate.findFirst({ where: { isDefault: true } }),
  ]);

  const currency = input.currency ?? settings?.currency ?? "ARS";
  const header =
    input.header?.trim() ||
    template?.header?.trim() ||
    `${settings?.businessName ?? "Mycelium Electrónica"} | ${settings?.tagline ?? "Tecnología que resuelve."}`;
  const footer =
    input.footer?.trim() ||
    template?.footer?.trim() ||
    `Consultá disponibilidad por WhatsApp: ${settings?.whatsapp ?? ""}`;

  const lines = items.map((item) => {
    const price = formatMoney(item.priceCents, currency);
    return `• ${item.name} — ${price}${item.kind === "SERVICE" ? " (servicio)" : ""}`;
  });

  const categoryTags = Array.from(
    new Set(["MyceliumElectronica", ...items.map((item) => categoryHashtag(item.category.name))]),
  ).filter(Boolean);

  const presetTags = (template?.hashtags ?? "")
    .split(/\s+/)
    .map((tag) => tag.trim())
    .filter((tag) => tag.startsWith("#"));

  const hashtags = Array.from(
    new Set([...presetTags, ...categoryTags, ...(input.extraHashtags ?? [])]),
  )
    .map((tag) => (tag.startsWith("#") ? tag : `#${slugify(tag)}`))
    .join(" ");

  const base = [
    header,
    "",
    lines.length > 0 ? lines.join("\n") : "Consultanos por nuestros productos y servicios.",
    "",
    footer,
    "",
    hashtags,
  ]
    .filter((entry, index) => entry !== "" || index === 1)
    .join("\n")
    .trim();

  if (!input.aiPolish) return base;

  const provider = await resolveProvider().catch(() => null);
  if (!provider) return base;

  try {
    const { text } = await generateText({
      model: provider.model,
      system: [
        "Sos el community manager de Mycelium Electrónica, taller de electrónica en Argentina.",
        "Reescribí la publicación para redes manteniendo EXACTAMENTE los precios, nombres de productos y datos de contacto.",
        "Tono cercano, profesional, sin exageraciones ni promesas falsas. Máximo 900 caracteres.",
        "Devolvé solo el texto final, sin explicaciones.",
      ].join(" "),
      prompt: base,
      temperature: 0.6,
      maxOutputTokens: 500,
    });
    return text.trim() || base;
  } catch {
    return base;
  }
}
