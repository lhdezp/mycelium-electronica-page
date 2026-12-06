import { formatPriceFromCup, formatUsdEquivalent } from "@/lib/money";
import { slugify } from "@/lib/utils";
import type { SocialNetwork } from "@/lib/social-presets";

export type SocialFormatItem = {
  name: string;
  priceCents: number;
  kind: "PRODUCT" | "SERVICE";
  category: string;
};

export type SocialFormatInput = {
  items: SocialFormatItem[];
  network: SocialNetwork;
  header?: string;
  footer?: string;
  extraHashtags?: string[];
  currency?: string;
  cupPerUsd?: number;
  showUsd?: boolean;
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

function bold(text: string, network: SocialNetwork) {
  // WhatsApp and Telegram share the *bold* convention; Facebook renders it as
  // plain text, so we leave it untouched there.
  return network === "FACEBOOK" ? text : `*${text}*`;
}

export function buildSocialHashtags(input: SocialFormatInput) {
  const categoryTags = input.items.map((item) => categoryHashtag(item.category));
  const tags = Array.from(
    new Set([
      "#MyceliumElectronica",
      ...categoryTags,
      ...(input.extraHashtags ?? []),
    ]),
  ).filter(Boolean);

  return tags
    .map((tag) => (tag.startsWith("#") ? tag : `#${slugify(tag)}`))
    .join(" ");
}

export function formatSocialPost(input: SocialFormatInput) {
  const currency = input.currency ?? "CUP";
  const cupPerUsd = input.cupPerUsd && input.cupPerUsd > 0 ? input.cupPerUsd : 1;
  // The USD equivalent only makes sense when CUP is the primary currency.
  const showUsd = Boolean(
    input.showUsd && currency.toUpperCase() === "CUP" && cupPerUsd > 0,
  );

  const lines = input.items.map((item) => {
    const price = formatPriceFromCup(item.priceCents, currency, cupPerUsd);
    const usd = showUsd
      ? ` (${formatUsdEquivalent(item.priceCents, cupPerUsd)})`
      : "";
    return `• ${bold(item.name, input.network)} — ${price}${usd}`;
  });

  const header = input.header?.trim();
  const footer = input.footer?.trim();
  const hashtags = buildSocialHashtags(input);

  const blocks = [
    header ? bold(header, input.network) : "",
    lines.length > 0
      ? lines.join("\n")
      : "Consultanos por nuestros productos y servicios.",
    footer ?? "",
    hashtags,
  ].filter(Boolean);

  return blocks.join("\n\n").trim();
}
