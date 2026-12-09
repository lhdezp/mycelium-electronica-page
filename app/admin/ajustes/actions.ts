"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { ok, type ActionResult } from "@/lib/action-result";

export async function updateSettingsAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("SETTINGS_MANAGE");

  const get = (key: string) => String(formData.get(key) ?? "").trim();

  const exchangeRate = Math.max(1, Math.trunc(Number(get("exchangeRateCupPerUsd")) || 1));

  const data = {
    businessName: get("businessName") || "Mycelium Electrónica",
    tagline: get("tagline"),
    heroTitle: get("heroTitle"),
    heroSubtitle: get("heroSubtitle"),
    about: get("about") || null,
    whatsapp: get("whatsapp") || null,
    email: get("email") || null,
    facebookUrl: get("facebookUrl") || null,
    instagramUrl: get("instagramUrl") || null,
    phone: get("phone") || null,
    address: get("address") || null,
    hours: get("hours") || null,
    currency: get("currency") === "USD" ? "USD" : "CUP",
    exchangeRateCupPerUsd: exchangeRate,
    showUsdPrices: formData.get("showUsdPrices") === "on",
    timezone: get("timezone") || "America/Argentina/Buenos_Aires",
    aiEnabled: formData.get("aiEnabled") === "on",
  };

  await db.businessSettings.upsert({
    where: { id: "singleton" },
    update: data,
    create: { id: "singleton", ...data },
  });

  revalidatePath("/", "layout");
  revalidatePath("/admin/ajustes");
  revalidatePath("/");
  return ok("Ajustes guardados.");
}
