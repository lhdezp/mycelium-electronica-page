import { getCurrentUser, can } from "@/lib/auth-helpers";
import { uploadImageBuffer, isCloudinaryConfigured } from "@/lib/cloudinary";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });
  if (!can(user, "CATALOG_WRITE") && !can(user, "IMAGES_GENERATE")) {
    return Response.json({ error: "Sin permiso para subir imágenes." }, { status: 403 });
  }
  if (!isCloudinaryConfigured()) {
    return Response.json(
      { error: "Cloudinary no está configurado. Agrega las credenciales en el entorno." },
      { status: 503 },
    );
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return Response.json({ error: "Adjunta una imagen." }, { status: 400 });
  }
  if (!file.type.startsWith("image/")) {
    return Response.json({ error: "El archivo debe ser una imagen." }, { status: 415 });
  }
  if (file.size > 3.5 * 1024 * 1024) {
    return Response.json({ error: "La imagen supera los 3.5 MB." }, { status: 413 });
  }

  try {
    const uploaded = await uploadImageBuffer(
      Buffer.from(await file.arrayBuffer()),
      "mycelium/catalog",
    );
    return Response.json(uploaded);
  } catch (error) {
    console.error("[admin/upload]", error);
    return Response.json(
      { error: "No pudimos subir la imagen." },
      { status: 502 },
    );
  }
}
