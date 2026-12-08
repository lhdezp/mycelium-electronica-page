import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { CheckoutClient } from "@/components/cart/checkout-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Finalizar pedido",
  description: "Revisa tu pedido y envíalo por WhatsApp a Mycelium Electrónica.",
};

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
