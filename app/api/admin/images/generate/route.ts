import { db } from "@/lib/db";
import { getCurrentUser, can } from "@/lib/auth-helpers";
import { uploadImageBuffer, isCloudinaryConfigured } from "@/lib/cloudinary";
import {
  fetchImageAsReference,
  generatePromoImage,
  refineImagePrompt,
} from "@/lib/ai/image";
import { checkRateLimit } from "@/lib/ai/rate-limit";
import { threadTitle } from "@/lib/chat-title";
import { getSettings } from "@/lib/settings";
import {
  toImageChatMessage,
  toImageThreadSummary,
} from "@/lib/images/chat";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const INSTRUCTION_MIN_LENGTH = 3;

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

  const limited = await checkRateLimit(`images:${user.id}`, 10, 10).catch(() => ({
    allowed: true,
  }));
  if (!limited.allowed) {
    return Response.json(
      { error: "Demasiadas imágenes seguidas. Espera unos minutos." },
      { status: 429 },
    );
  }

  const form = await request.formData();
  const instruction = String(form.get("instruction") ?? "").trim();
  const threadId = String(form.get("threadId") ?? "").trim() || undefined;
  const providerId = String(form.get("providerId") ?? "").trim() || undefined;
  const imageModel = String(form.get("imageModel") ?? "").trim() || undefined;
  const reference = form.get("reference");
  const usePrevious = String(form.get("usePrevious") ?? "1") !== "0";

  if (instruction.length < INSTRUCTION_MIN_LENGTH) {
    return Response.json({ error: "Describe el cambio con más detalle." }, { status: 400 });
  }

  const thread = threadId
    ? await db.imageThread.findFirst({ where: { id: threadId, userId: user.id } })
    : null;
  if (threadId && !thread) {
    return Response.json({ error: "La conversación ya no está disponible." }, { status: 404 });
  }

  const previousMessage = thread
    ? await db.imageMessage.findFirst({
        where: { threadId: thread.id, role: "ASSISTANT", assetId: { not: null } },
        orderBy: { createdAt: "desc" },
        include: { asset: true },
      })
    : null;

  const previousAsset = previousMessage?.asset ?? null;
  const previousPrompt = previousAsset?.prompt ?? previousMessage?.content ?? null;

  let prompt = instruction;
  let refined = false;
  if (previousPrompt) {
    const settings = await getSettings();
    const result = await refineImagePrompt({
      previousPrompt,
      instruction,
      businessName: settings.businessName,
    });
    prompt = result.prompt;
    refined = result.refined;
  }

  let referenceImage: { buffer: Buffer; mime: string } | null = null;
  let referenceUpload: { url: string; publicId: string } | null = null;
  if (reference instanceof File && reference.size > 0) {
    referenceImage = {
      buffer: Buffer.from(await reference.arrayBuffer()),
      mime: reference.type || "image/png",
    };
  } else if (usePrevious && previousAsset?.resultUrl) {
    referenceImage = await fetchImageAsReference(previousAsset.resultUrl);
  }

  try {
    if (referenceImage) {
      referenceUpload = await uploadImageBuffer(referenceImage.buffer, "mycelium/references");
    }

    const generated = await generatePromoImage({
      prompt,
      reference: referenceImage,
      configId: providerId,
      modelId: imageModel,
    });
    const upload = await uploadImageBuffer(generated.buffer, "mycelium/promos");

    const sourceImageUrl =
      referenceUpload?.url ?? (usePrevious ? previousAsset?.resultUrl ?? null : null);

    const result = await db.$transaction(async (tx) => {
      const threadRecord =
        thread ??
        (await tx.imageThread.create({
          data: { userId: user.id, title: threadTitle(instruction) },
        }));

      const userMessage = await tx.imageMessage.create({
        data: {
          threadId: threadRecord.id,
          role: "USER",
          content: instruction,
          referenceUrl: referenceUpload?.url ?? null,
          referencePublicId: referenceUpload?.publicId ?? null,
        },
      });

      const asset = await tx.generatedAsset.create({
        data: {
          type: "PROMO_IMAGE",
          prompt,
          resultUrl: upload.url,
          publicId: upload.publicId,
          sourceImageUrl,
          sourceAssetId: previousAsset?.id ?? null,
          createdById: user.id,
        },
      });

      const assistantMessage = await tx.imageMessage.create({
        data: {
          threadId: threadRecord.id,
          role: "ASSISTANT",
          content: prompt,
          assetId: asset.id,
        },
        include: { asset: true },
      });

      await tx.imageThread.update({
        where: { id: threadRecord.id },
        data: { updatedAt: new Date() },
      });

      return { thread: threadRecord, userMessage, message: assistantMessage };
    });

    return Response.json({
      thread: toImageThreadSummary(result.thread),
      userMessage: toImageChatMessage(result.userMessage),
      message: toImageChatMessage(result.message),
      refined,
    });
  } catch (error) {
    console.error("[images/generate]", error);
    const detail = error instanceof Error ? error.message : "";
    const message = detail
      ? `No pudimos generar la imagen: ${detail.slice(0, 160)}`
      : "No pudimos generar la imagen. Intenta con otro proveedor o prompt.";
    return Response.json({ error: message }, { status: 502 });
  }
}
