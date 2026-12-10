"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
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

export async function deleteThreadAction(formData: FormData): Promise<ActionResult> {
  const user = await requirePermission("IMAGES_GENERATE");
  const threadId = String(formData.get("id") ?? "");
  if (!threadId) return fail("Conversación inválida.");

  // Reference uploads belong only to this thread, so destroy them on delete.
  const messages = await db.imageMessage.findMany({
    where: { threadId, thread: { userId: user.id }, referencePublicId: { not: null } },
    select: { referencePublicId: true },
  });
  for (const message of messages) {
    if (message.referencePublicId) await destroyImage(message.referencePublicId);
  }

  // Generated assets are intentionally left untouched: they may be reused by the
  // catalog or social posts, and derived assets depend on them via sourceAssetId.
  const deleted = await db.imageThread.deleteMany({
    where: { id: threadId, userId: user.id },
  });
  if (deleted.count === 0) return fail("La conversación ya no existe.");

  revalidatePath("/admin/imagenes");

  if (formData.get("wasActive") === "1") redirect("/admin/imagenes?hilo=nueva");
  return ok("Conversación eliminada.");
}
