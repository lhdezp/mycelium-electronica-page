import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { canAny } from "@/lib/auth/current-user";
import {
  readUpload,
  requireStaff,
  uploadIfPresent,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  return handleApi(async () => {
    const user = await requireStaff(request);
    if (!canAny(user, ["CATALOG_WRITE", "IMAGES_GENERATE"])) {
      throw ApiError.forbidden("Sin permiso para subir imágenes.");
    }
    const { file } = await readUpload(request);
    if (!file) throw ApiError.badRequest("Adjunta una imagen.");
    const uploaded = await uploadIfPresent(file, "catalog");
    if (!uploaded) throw ApiError.badRequest("Adjunta una imagen.");
    return apiJson({ url: uploaded.url, publicId: uploaded.publicId });
  });
}
