import type { MetadataRoute } from "next";
import { getSettings } from "@/lib/settings";
import { brandIconUrl, brandMaskableUrl } from "@/lib/brand";

// The icon set depends on the logo uploaded in settings, so the manifest must
// be generated per request instead of cached at build time.
export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const settings = await getSettings();
  const { logoPngUrl } = settings;

  // SVG is not valid for manifest icons, so a custom logo always goes through
  // the PNG transform. Without a raster upload we keep the shipped icons.
  const icons: MetadataRoute.Manifest["icons"] = logoPngUrl
    ? [
        {
          src: brandIconUrl(logoPngUrl, 192),
          sizes: "192x192",
          type: "image/png",
          purpose: "any",
        },
        {
          src: brandIconUrl(logoPngUrl, 512),
          sizes: "512x512",
          type: "image/png",
          purpose: "any",
        },
        {
          src: brandMaskableUrl(logoPngUrl, 512),
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ]
    : [
        {
          src: "/icon-192.png",
          sizes: "192x192",
          type: "image/png",
          purpose: "any",
        },
        {
          src: "/icon-512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "any",
        },
        {
          src: "/maskable-512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
        {
          src: "/logo.svg",
          sizes: "any",
          type: "image/svg+xml",
          purpose: "any",
        },
      ];

  return {
    name: settings.businessName,
    short_name: settings.shortName,
    description:
      settings.businessDescription ??
      `${settings.businessName}: catálogo de productos y servicios con pedidos por WhatsApp.`,
    start_url: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#0387D1",
    orientation: "portrait-primary",
    lang: "es-419",
    categories: ["shopping", "business", "productivity"],
    icons,
  };
}
