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

export const SOCIAL_PRESETS: SocialPreset[] = [
  {
    id: "promo",
    name: "Promo del taller",
    header: "🔧 Mycelium Electrónica",
    footer: "📍 Coordinamos por WhatsApp. Diagnóstico sin cargo con reparación.",
    hashtags: "#MyceliumElectronica #Tecnología",
  },
  {
    id: "novedades",
    name: "Nuevos ingresos",
    header: "✨ Novedades en Mycelium",
    footer: "Stock limitado. Reserva el tuyo por WhatsApp.",
    hashtags: "#MyceliumElectronica #Novedades",
  },
  {
    id: "servicio",
    name: "Servicio técnico",
    header: "💻 Servicio técnico especializado",
    footer: "Diagnóstico claro y garantía real. Escríbenos por WhatsApp.",
    hashtags: "#MyceliumElectronica #ServicioTecnico",
  },
];
