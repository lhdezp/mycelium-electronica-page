"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import {
  destroyImage,
  isCloudinaryConfigured,
  uploadImageBuffer,
} from "@/lib/cloudinary";
import { fail, ok, type ActionResult } from "@/lib/action-result";

export type AnnouncementFormState = { error?: string; ok?: boolean };

const MAX_IMAGE_BYTES = 3.5 * 1024 * 1024;

function revalidateAnnouncements() {
  revalidatePath("/admin/anuncios");
  revalidatePath("/");
  revalidatePath("/anuncios/[id]", "page");
}

export async function saveAnnouncementAction(
  _prev: AnnouncementFormState,
  formData: FormData,
): Promise<AnnouncementFormState> {
  try {
    await requirePermission("CATALOG_WRITE");

    const id = String(formData.get("id") ?? "").trim();
    const title = String(formData.get("title") ?? "").trim();
    const details = String(formData.get("details") ?? "").trim() || null;
    const sortOrder = Math.trunc(Number(formData.get("sortOrder") ?? 0) || 0);
    const isActive = formData.get("isActive") === "on";
    let imageUrl = String(formData.get("imageUrl") ?? "").trim();
    let publicId = String(formData.get("publicId") ?? "").trim() || null;

    if (title.length < 2) return { error: "El título es obligatorio." };

    const imageFile = formData.get("imageFile");
    if (imageFile instanceof File && imageFile.size > 0) {
      if (!imageFile.type.startsWith("image/")) {
        return { error: "El archivo debe ser una imagen." };
      }
      if (imageFile.size > MAX_IMAGE_BYTES) {
        return { error: "La imagen supera los 3.5 MB." };
      }
      if (!isCloudinaryConfigured()) {
        return { error: "Cloudinary no está configurado." };
      }
      const uploaded = await uploadImageBuffer(
        Buffer.from(await imageFile.arrayBuffer()),
        "mycelium/anuncios",
      );
      imageUrl = uploaded.url;
      publicId = uploaded.publicId;
    }

    if (!imageUrl) {
      return { error: "El anuncio necesita una imagen." };
    }

    if (id) {
      const previous = await db.announcement.findUnique({ where: { id } });
      await db.announcement.update({
        where: { id },
        data: { title, details, imageUrl, publicId, sortOrder, isActive },
      });
      if (previous?.publicId && previous.publicId !== publicId) {
        await destroyImage(previous.publicId);
      }
    } else {
      await db.announcement.create({
        data: { title, details, imageUrl, publicId, sortOrder, isActive },
      });
    }

    revalidateAnnouncements();
    return { ok: true };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "No pudimos guardar el anuncio.",
    };
  }
}

export async function deleteAnnouncementAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("CATALOG_WRITE");
  const id = String(formData.get("id") ?? "");
  if (!id) return fail("Anuncio inválido.");

  const announcement = await db.announcement.findUnique({ where: { id } });
  if (!announcement) return fail("El anuncio ya no existe.");

  await db.announcement.delete({ where: { id } });
  if (announcement.publicId) await destroyImage(announcement.publicId);

  revalidateAnnouncements();
  return ok("Anuncio eliminado.");
}
