export type SocialNetwork = "FACEBOOK" | "WHATSAPP" | "TELEGRAM";

export const SOCIAL_NETWORKS: { value: SocialNetwork; label: string }[] = [
  { value: "FACEBOOK", label: "Facebook" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "TELEGRAM", label: "Telegram" },
];

export type SocialPreset = {
  id: string;
  name: string;
  header: string;
  footer: string;
  hashtags: string;
};

type PresetIdentity = {
  businessName: string;
  shortName: string;
  tagline: string;
  defaultHashtag: string;
};

/**
 * Presets are starting points, not fixed copy: the brand parts are
 * interpolated from the business identity so the same templates work for
 * any install. The admin can still override every field.
 */
export function buildSocialPresets(
  identity: PresetIdentity,
): SocialPreset[] {
  const tag = identity.defaultHashtag ? `#${identity.defaultHashtag}` : "";
  const tags = (extra: string) =>
    [tag, extra].filter(Boolean).join(" ");

  return [
    {
      id: "promo",
      name: "Promo del negocio",
      header: `🏷️ ${identity.businessName}`,
      footer: "📍 Coordinamos por WhatsApp. Escríbenos y te confirmamos disponibilidad.",
      hashtags: tags("#Ofertas"),
    },
    {
      id: "novedades",
      name: "Nuevos ingresos",
      header: `✨ Novedades en ${identity.shortName}`,
      footer: "Stock limitado. Reserva el tuyo por WhatsApp.",
      hashtags: tags("#Novedades"),
    },
    {
      id: "tagline",
      name: "Frase de marca",
      header: `💬 ${identity.tagline}`,
      footer: "Escribinos por WhatsApp y te asesoramos.",
      hashtags: tags("#Servicio"),
    },
  ];
}
