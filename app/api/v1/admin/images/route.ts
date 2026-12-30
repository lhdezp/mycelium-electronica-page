import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { destroyImage, isCloudinaryConfigured, uploadImageBuffer } from "@/lib/cloudinary";
import {
  fetchImageAsReference,
  generatePromoImage,
  refineImagePrompt,
} from "@/lib/ai/image";
import { checkRateLimit } from "@/lib/ai/rate-limit";
import { threadTitle } from "@/lib/chat-title";
import { getSettings } from "@/lib/settings";
import { toImageChatMessage, toImageThreadSummary } from "@/lib/images/chat";
import {
  asBoolean,
  readMixedRequest,
  requireStaffPermission,
  trimmed,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const INSTRUCTION_MIN_LENGTH = 3;

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "IMAGES_GENERATE");
    const url = new URL(request.url);
    const hilo = (url.searchParams.get("hilo") ?? "").trim();
    const requestedThreadId =
      (url.searchParams.get("threadId") ?? "").trim() ||
      (hilo && hilo !== "nueva" ? hilo : "");

    const [threads, threadWithMessages, assets, imageConfigs] = await Promise.all([
      db.imageThread.findMany({
        where: { userId: user.id },
        orderBy: { updatedAt: "desc" },
        take: 20,
      }),
      requestedThreadId
        ? db.imageThread.findFirst({
            where: { id: requestedThreadId, userId: user.id },
            include: {
              messages: {
                orderBy: { createdAt: "desc" },
                take: 80,
                include: { asset: true },
              },
            },
          })
        : hilo === "nueva"
          ? Promise.resolve(null)
          : db.imageThread.findFirst({
              where: { userId: user.id },
              orderBy: { updatedAt: "desc" },
              include: {
                messages: {
                  orderBy: { createdAt: "desc" },
                  take: 80,
                  include: { asset: true },
                },
              },
            }),
      db.generatedAsset.findMany({
        where: { type: "PROMO_IMAGE", createdById: user.id },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      db.aiProviderConfig.findMany({
        where: {
          isEnabled: true,
          apiKeyCipher: { not: null },
          models: { some: { capability: "IMAGE" } },
        },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        select: {
          id: true,
          label: true,
          provider: true,
          models: {
            where: { capability: "IMAGE" },
            orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
            select: { modelId: true, isDefault: true },
          },
        },
      }),
    ]);

    const activeThread = threadWithMessages
      ? {
          summary: toImageThreadSummary(threadWithMessages),
          messages: [...threadWithMessages.messages]
            .reverse()
            .map((message) => toImageChatMessage(message)),
        }
      : null;

    return apiJson({
      cloudinaryConfigured: isCloudinaryConfigured(),
      threads: threads.map((thread) => toImageThreadSummary(thread)),
      activeThread,
      assets: assets.map((asset) => ({
        id: asset.id,
        resultUrl: asset.resultUrl,
        prompt: asset.prompt,
        createdAt: asset.createdAt.toISOString(),
      })),
      providers: imageConfigs.map((config) => ({
        configId: config.id,
        label: config.label,
        provider: config.provider,
        modelIds: config.models.map((model) => model.modelId),
        defaultModelId:
          config.models.find((model) => model.isDefault)?.modelId ??
          config.models[0]?.modelId,
      })),
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "IMAGES_GENERATE");
    const { body, files } = await readMixedRequest(request);
    const action = trimmed(body.action, "generate");

    if (action === "delete-asset") {
      const id = trimmed(body.id);
      if (!id) throw ApiError.badRequest("Imagen inválida.");
      const asset = await db.generatedAsset.findUnique({ where: { id } });
      if (!asset || asset.type !== "PROMO_IMAGE") {
        throw ApiError.notFound("La imagen ya no existe.");
      }
      if (asset.createdById !== user.id && user.role !== "ADMIN") {
        throw ApiError.forbidden("No puedes eliminar esta imagen.");
      }
      if (asset.publicId) await destroyImage(asset.publicId);
      await db.generatedAsset.delete({ where: { id } });
      return apiJson({ message: "Imagen eliminada." });
    }

    if (action === "delete-thread") {
      const threadId = trimmed(body.id ?? body.threadId);
      if (!threadId) throw ApiError.badRequest("Conversación inválida.");
      const messages = await db.imageMessage.findMany({
        where: { threadId, thread: { userId: user.id }, referencePublicId: { not: null } },
        select: { referencePublicId: true },
      });
      for (const message of messages) {
        if (message.referencePublicId) await destroyImage(message.referencePublicId);
      }
      const deleted = await db.imageThread.deleteMany({
        where: { id: threadId, userId: user.id },
      });
      if (deleted.count === 0) throw ApiError.notFound("La conversación ya no existe.");
      return apiJson({ message: "Conversación eliminada." });
    }

    if (action !== "generate") throw ApiError.badRequest("Acción no válida.");

    if (!isCloudinaryConfigured()) {
      throw ApiError.serviceUnavailable(
        "Cloudinary no está configurado. Agrega las credenciales en el entorno.",
      );
    }

    const limited = await checkRateLimit(`images:${user.id}`, 10, 10).catch(() => ({
      allowed: true,
    }));
    if (!limited.allowed) {
      throw ApiError.rateLimited("Demasiadas imágenes seguidas. Espera unos minutos.");
    }

    const instruction = trimmed(body.instruction);
    const threadId = trimmed(body.threadId) || undefined;
    const providerId = trimmed(body.providerId) || undefined;
    const imageModel = trimmed(body.imageModel) || undefined;
    const usePrevious =
      body.usePrevious === undefined ? true : asBoolean(body.usePrevious, true);

    if (instruction.length < INSTRUCTION_MIN_LENGTH) {
      throw ApiError.badRequest("Describe el cambio con más detalle.");
    }

    const thread = threadId
      ? await db.imageThread.findFirst({ where: { id: threadId, userId: user.id } })
      : null;
    if (threadId && !thread) {
      throw ApiError.notFound("La conversación ya no está disponible.");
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

    const referenceFile = files.reference ?? files.imageFile ?? files.file ?? null;
    let referenceImage: { buffer: Buffer; mime: string } | null = null;
    let referenceUpload: { url: string; publicId: string } | null = null;
    if (referenceFile) {
      referenceImage = {
        buffer: referenceFile.buffer,
        mime: referenceFile.mime || "image/png",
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

      return apiJson({
        thread: toImageThreadSummary(result.thread),
        userMessage: toImageChatMessage(result.userMessage),
        message: toImageChatMessage(result.message),
        refined,
      });
    } catch (error) {
      console.error("[api/v1/admin/images/generate]", error);
      const detail = error instanceof Error ? error.message : "";
      const message = detail
        ? `No pudimos generar la imagen: ${detail.slice(0, 160)}`
        : "No pudimos generar la imagen. Intenta con otro proveedor o prompt.";
      throw new ApiError(502, "service_unavailable", message);
    }
  });
}
