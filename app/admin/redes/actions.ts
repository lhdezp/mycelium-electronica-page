"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { buildSocialPost } from "@/lib/social";
import type { SocialNetwork } from "@/lib/social-presets";

export type SocialState = { text?: string; error?: string };

const NETWORKS: SocialNetwork[] = ["FACEBOOK", "WHATSAPP", "TELEGRAM"];

export async function generateSocialAction(
  _prev: SocialState,
  formData: FormData,
): Promise<SocialState> {
  try {
    const user = await requirePermission("SOCIAL_GENERATE");
    const itemIds = formData.getAll("itemIds").map(String).filter(Boolean);
    if (itemIds.length === 0) return { error: "Elegí al menos un ítem." };

    const rawNetwork = String(formData.get("network") ?? "FACEBOOK") as SocialNetwork;
    const network = NETWORKS.includes(rawNetwork) ? rawNetwork : "FACEBOOK";

    const text = await buildSocialPost({
      itemIds,
      network,
      header: String(formData.get("header") ?? ""),
      footer: String(formData.get("footer") ?? ""),
      aiPolish: formData.get("aiPolish") === "on",
      extraHashtags: String(formData.get("hashtags") ?? "")
        .split(/\s+/)
        .filter(Boolean),
    });

    await db.generatedAsset.create({
      data: {
        type: "SOCIAL_POST",
        textContent: text,
        itemIds,
        createdById: user.id,
      },
    });

    revalidatePath("/admin/redes");
    return { text };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "No pudimos generar la publicación.",
    };
  }
}
