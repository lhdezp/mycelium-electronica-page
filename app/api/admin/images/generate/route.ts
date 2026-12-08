import { getCurrentUser, can } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import { uploadImageBuffer, isCloudinaryConfigured } from "@/lib/cloudinary";
import { generatePromoImage } from "@/lib/ai/image";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });
  if (!can(user, "IMAGES_GENERATE")) {
    return Response.json({ error: "Sin permiso para generar imágenes." }, { status: 403 });
  }
  if (!isCloudinaryConfigured()) {
    return Response.json(
      { error: "Cloudinary no está configurado. Agrega las credenciales en el entorno." },
      { status: 503 },
    );
  }

  const form = await request.formData();
  const prompt = String(form.get("prompt") ?? "").trim();
  const providerId = String(form.get("providerId") ?? "").trim() || undefined;
  const imageModel = String(form.get("imageModel") ?? "").trim() || undefined;
  const reference = form.get("reference");

  if (prompt.length < 8) {
    return Response.json({ error: "Describe la imagen con más detalle." }, { status: 400 });
  }

  try {
    const referenceImage =
      reference instanceof File && reference.size > 0
        ? { buffer: Buffer.from(await reference.arrayBuffer()), mime: reference.type || "image/png" }
        : null;

    const generated = await generatePromoImage({
      prompt,
      reference: referenceImage,
      configId: providerId,
      modelId: imageModel,
    });
    const upload = await uploadImageBuffer(generated.buffer, "mycelium/promos");

    await db.generatedAsset.create({
      data: {
        type: "PROMO_IMAGE",
        prompt,
        sourceImageUrl: referenceImage ? "upload:reference" : null,
        resultUrl: upload.url,
        publicId: upload.publicId,
        createdById: user.id,
      },
    });

    return Response.json({ url: upload.url, publicId: upload.publicId });
  } catch (error) {
    console.error("[images/generate]", error);
    const detail = error instanceof Error ? error.message : "";
    const message = detail
      ? `No pudimos generar la imagen: ${detail.slice(0, 160)}`
      : "No pudimos generar la imagen. Intenta con otro proveedor o prompt.";
    return Response.json({ error: message }, { status: 502 });
  }
}
