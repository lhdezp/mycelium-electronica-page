import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { CheckoutClient } from "@/components/cart/checkout-client";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings();
  return {
    title: "Finalizar pedido",
    description: `Revisa tu pedido y envíalo por WhatsApp a ${settings.businessName}.`,
  };
}

export default async function CartPage() {
  const settings = await getSettings();

  return (
    <CheckoutClient
      whatsapp={settings.whatsapp}
      businessName={settings.businessName}
      currency={settings.currency}
      cupPerUsd={settings.exchangeRateCupPerUsd}
    />
  );
}
