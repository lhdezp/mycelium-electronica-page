import "server-only";
import type { GeneratedAsset, ImageMessage, ImageThread } from "@prisma/client";
import type {
  ImageAssetView,
  ImageChatMessage,
  ImageThreadSummary,
} from "@/lib/chat-types";

export function toImageAssetView(asset: GeneratedAsset | null): ImageAssetView | null {
  if (!asset) return null;
  return {
    id: asset.id,
    url: asset.resultUrl,
    publicId: asset.publicId,
    prompt: asset.prompt,
  };
}

export function toImageChatMessage(
  message: ImageMessage & { asset?: GeneratedAsset | null },
): ImageChatMessage {
  return {
    id: message.id,
    role: message.role === "USER" ? "USER" : "ASSISTANT",
    content: message.content,
    createdAt: message.createdAt.toISOString(),
    asset: toImageAssetView(message.asset ?? null),
    attachment: message.referenceUrl
      ? { url: message.referenceUrl, name: "Imagen guía" }
      : null,
  };
}

export function toImageThreadSummary(thread: ImageThread): ImageThreadSummary {
  return {
    id: thread.id,
    title: thread.title,
    updatedAt: thread.updatedAt.toISOString(),
  };
}
