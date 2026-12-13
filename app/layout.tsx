import type { Metadata, Viewport } from "next";
import { Inter, Lato } from "next/font/google";
import { Toaster } from "sonner";
import { getSettings } from "@/lib/settings";
import { brandIconUrl, brandSocialUrl, isSvgUrl } from "@/lib/brand";
import { SiteChrome } from "@/components/layout/site-chrome";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const lato = Lato({
  variable: "--font-lato",
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  style: ["normal", "italic"],
  display: "swap",
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://myceliumelectronica.com";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings();

  // SVG favicons are supported by modern browsers; the PNG raster is the
  // fallback for everything that cannot render vectors (Apple touch, OG).
  const iconUrl = isSvgUrl(settings.logoUrl)
    ? settings.logoUrl
    : brandIconUrl(settings.logoUrl, 192);
  const iconType = isSvgUrl(iconUrl) ? "image/svg+xml" : "image/png";
  const appleIcon = settings.logoPngUrl
    ? brandIconUrl(settings.logoPngUrl, 180, true)
    : "/icon-192.png";
  const socialImage = settings.logoPngUrl
    ? brandSocialUrl(settings.logoPngUrl)
    : "/og-image.png";

  const title = `${settings.businessName} | ${settings.tagline}`;
  const description =
    settings.businessDescription ??
    `${settings.businessName}: catálogo de productos y servicios, pedidos por WhatsApp.`;

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: title,
      template: `%s | ${settings.businessName}`,
    },
    description,
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [{ url: iconUrl, type: iconType }],
      apple: [{ url: appleIcon, sizes: "180x180", type: "image/png" }],
    },
    openGraph: {
      title,
      description,
      type: "website",
      locale: "es_419",
      url: "/",
      siteName: settings.businessName,
      images: [
        {
          url: socialImage,
          width: 1200,
          height: 630,
          alt: settings.businessName,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [socialImage],
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#0387D1",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();

  return (
    <html lang="es-419" className={`${inter.variable} ${lato.variable} h-full`}>
      <body className="min-h-full bg-white antialiased">
        <SiteChrome
          settings={{
            businessName: settings.businessName,
            shortName: settings.shortName,
            tagline: settings.tagline,
            whatsapp: settings.whatsapp,
            email: settings.email,
            facebookUrl: settings.facebookUrl,
            instagramUrl: settings.instagramUrl,
            address: settings.address,
            hours: settings.hours,
            logoUrl: settings.logoUrl,
            aiEnabled: settings.aiEnabled,
            currency: settings.currency,
            exchangeRateCupPerUsd: settings.exchangeRateCupPerUsd,
            showUsdPrices: settings.showUsdPrices,
          }}
        >
          {children}
        </SiteChrome>
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
