"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { buildSocialPost } from "@/lib/social";

export type SocialState = { text?: string; error?: string };

export async function generateSocialAction(
  _prev: SocialState,
  formData: FormData,
): Promise<SocialState> {
  try {
    const user = await requirePermission("SOCIAL_GENERATE");
    const itemIds = formData.getAll("itemIds").map(String).filter(Boolean);
    if (itemIds.length === 0) return { error: "Elegí al menos un ítem." };

    const text = await buildSocialPost({
      itemIds,
      header: String(formData.get("header") ?? ""),
      footer: String(formData.get("footer") ?? ""),
      templateId: String(formData.get("templateId") ?? "") || null,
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

export async function saveTemplateAction(formData: FormData) {
  await requirePermission("SOCIAL_GENERATE");
  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const header = String(formData.get("header") ?? "").trim() || null;
  const footer = String(formData.get("footer") ?? "").trim() || null;
  const hashtags = String(formData.get("hashtags") ?? "").trim() || null;
  const isDefault = formData.get("isDefault") === "on";

  if (name.length < 2) return;

  if (isDefault) {
    await db.socialTemplate.updateMany({ data: { isDefault: false } });
  }

  if (id) {
    await db.socialTemplate.update({
      where: { id },
      data: { name, header, footer, hashtags, isDefault },
    });
  } else {
    await db.socialTemplate.create({ data: { name, header, footer, hashtags, isDefault } });
  }

  revalidatePath("/admin/redes");
}

export async function deleteTemplateAction(formData: FormData) {
  await requirePermission("SOCIAL_GENERATE");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await db.socialTemplate.delete({ where: { id } });
  revalidatePath("/admin/redes");
}
