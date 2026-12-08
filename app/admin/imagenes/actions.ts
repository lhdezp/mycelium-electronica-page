"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { destroyImage } from "@/lib/cloudinary";

export async function deleteGeneratedAssetAction(formData: FormData) {
  const user = await requirePermission("IMAGES_GENERATE");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const asset = await db.generatedAsset.findUnique({ where: { id } });
  if (!asset || asset.type !== "PROMO_IMAGE") return;
  // The page only lists the current user's assets; keep it that way here.
  if (asset.createdById !== user.id && user.role !== "ADMIN") return;

  if (asset.publicId) await destroyImage(asset.publicId);
  await db.generatedAsset.delete({ where: { id } });

  revalidatePath("/admin/imagenes");
}
