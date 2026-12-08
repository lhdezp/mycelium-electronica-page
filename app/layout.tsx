import type { Metadata, Viewport } from "next";
import { Inter, Lato } from "next/font/google";
import { Toaster } from "sonner";
import { getSettings } from "@/lib/settings";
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

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Mycelium Electrónica | Tecnología que resuelve",
    template: "%s | Mycelium Electrónica",
  },
  description:
    "Taller de electrónica y catálogo de productos y servicios. Diagnóstico preciso, soluciones reales.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/logo.svg", type: "image/svg+xml" }],
    apple: [{ url: "/logo.svg" }],
  },
  openGraph: {
    title: "Mycelium Electrónica | Tecnología que resuelve",
    description:
      "Reparación, mantenimiento y componentes. Diagnóstico preciso, soluciones reales.",
    type: "website",
    locale: "es_419",
    url: "/",
    siteName: "Mycelium Electrónica",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Mycelium Electrónica",
      },
      {
        url: "/logo.svg",
        width: 500,
        height: 500,
        alt: "Mycelium Electrónica",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Mycelium Electrónica | Tecnología que resuelve",
    description:
      "Reparación, mantenimiento y componentes. Diagnóstico preciso, soluciones reales.",
    images: ["/og-image.png", "/logo.svg"],
  },
};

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
            tagline: settings.tagline,
            whatsapp: settings.whatsapp,
            email: settings.email,
            facebookUrl: settings.facebookUrl,
            instagramUrl: settings.instagramUrl,
            address: settings.address,
            hours: settings.hours,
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
