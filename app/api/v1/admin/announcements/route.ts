import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { can } from "@/lib/auth/current-user";
import { destroyImage } from "@/lib/cloudinary";
import {
  asBoolean,
  optionalString,
  readMixedRequest,
  requireStaffPermission,
  trimmed,
  uploadIfPresent,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "CATALOG_READ");
    const announcements = await db.announcement.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    });
    return apiJson({
      canWrite: can(user, "CATALOG_WRITE"),
      announcements: announcements.map((entry) => ({
        id: entry.id,
        title: entry.title,
        details: entry.details,
        imageUrl: entry.imageUrl,
        publicId: entry.publicId,
        sortOrder: entry.sortOrder,
        isActive: entry.isActive,
        createdAt: entry.createdAt.toISOString(),
      })),
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "CATALOG_WRITE");
    const { body, files } = await readMixedRequest(request);

    const id = trimmed(body.id);
    const title = trimmed(body.title);
    const details = optionalString(body.details);
    const sortOrder = Math.trunc(Number(body.sortOrder ?? 0) || 0);
    const isActive = asBoolean(body.isActive, false);
    let imageUrl = trimmed(body.imageUrl);
    let publicId = optionalString(body.publicId);

    if (title.length < 2) throw ApiError.badRequest("El título es obligatorio.");

    const uploaded = await uploadIfPresent(files.imageFile ?? files.file ?? null, "announcement");
    if (uploaded) {
      imageUrl = uploaded.url;
      publicId = uploaded.publicId;
    }

    if (!imageUrl) throw ApiError.badRequest("El anuncio necesita una imagen.");

    if (id) {
      const previous = await db.announcement.findUnique({ where: { id } });
      if (!previous) throw ApiError.notFound("El anuncio ya no existe.");
      await db.announcement.update({
        where: { id },
        data: { title, details, imageUrl, publicId, sortOrder, isActive },
      });
      if (previous.publicId && previous.publicId !== publicId) {
        await destroyImage(previous.publicId);
      }
    } else {
      await db.announcement.create({
        data: { title, details, imageUrl, publicId, sortOrder, isActive },
      });
    }

    return apiJson({ id: id || undefined, message: id ? "Anuncio actualizado." : "Anuncio creado." });
  });
}

export async function DELETE(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "CATALOG_WRITE");
    const url = new URL(request.url);
    let id = (url.searchParams.get("id") ?? "").trim();
    if (!id) {
      const body = await request.json().catch(() => ({}));
      id = trimmed((body as Record<string, unknown> | null)?.id);
    }
    if (!id) throw ApiError.badRequest("Anuncio inválido.");

    const announcement = await db.announcement.findUnique({ where: { id } });
    if (!announcement) throw ApiError.notFound("El anuncio ya no existe.");

    await db.announcement.delete({ where: { id } });
    if (announcement.publicId) await destroyImage(announcement.publicId);

    return apiJson({ message: "Anuncio eliminado." });
  });
}
