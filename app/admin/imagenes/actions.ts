"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { destroyImage } from "@/lib/cloudinary";
import { fail, ok, type ActionResult } from "@/lib/action-result";

export async function deleteGeneratedAssetAction(formData: FormData): Promise<ActionResult> {
  const user = await requirePermission("IMAGES_GENERATE");
  const id = String(formData.get("id") ?? "");
  if (!id) return fail("Imagen inválida.");

  const asset = await db.generatedAsset.findUnique({ where: { id } });
  if (!asset || asset.type !== "PROMO_IMAGE") return fail("La imagen ya no existe.");
  // The page only lists the current user's assets; keep it that way here.
  if (asset.createdById !== user.id && user.role !== "ADMIN") {
    return fail("No puedes eliminar esta imagen.");
  }

  if (asset.publicId) await destroyImage(asset.publicId);
  await db.generatedAsset.delete({ where: { id } });

  revalidatePath("/admin/imagenes");
  return ok("Imagen eliminada.");
}
