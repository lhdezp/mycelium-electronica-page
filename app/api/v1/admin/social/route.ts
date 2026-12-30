import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { requireStaffPermission, jsonBody, trimmed } from "@/lib/api/v1/admin/helpers";
import { buildSocialPost } from "@/lib/social";
import { buildSocialPresets, SOCIAL_NETWORKS, type SocialNetwork } from "@/lib/social-presets";
import { getSettings } from "@/lib/settings";
import { slugify } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NETWORKS: SocialNetwork[] = ["FACEBOOK", "WHATSAPP", "TELEGRAM"];

export async function GET(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "SOCIAL_GENERATE");
    const [items, settings] = await Promise.all([
      db.catalogItem.findMany({
        where: { isActive: true },
        include: { category: true, images: { orderBy: { sortOrder: "asc" }, take: 1 } },
        orderBy: [{ isFeatured: "desc" }, { name: "asc" }],
        take: 120,
      }),
      getSettings(),
    ]);

    const presets = buildSocialPresets({
      businessName: settings.businessName,
      shortName: settings.shortName,
      tagline: settings.tagline,
      defaultHashtag: settings.defaultHashtag,
    });

    return apiJson({
      networks: SOCIAL_NETWORKS,
      items: items.map((item) => ({
        id: item.id,
        name: item.name,
        price: Number(item.price),
        kind: item.kind,
        category: item.category?.name ?? "Sin categoría",
        imageUrl: item.images[0]?.url ?? null,
      })),
      presets,
      defaults: {
        header: `${settings.businessName} | ${settings.tagline}`,
        footer: `Consulta disponibilidad por WhatsApp: ${settings.whatsapp}`,
        hashtags: "",
        brandHashtag: settings.defaultHashtag,
        downloadBase: slugify(settings.businessName),
        currency: settings.currency,
        cupPerUsd: settings.exchangeRateCupPerUsd,
        showUsd: settings.showUsdPrices,
      },
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "SOCIAL_GENERATE");
    const body = await jsonBody(request);
    const itemIds = Array.isArray(body.itemIds)
      ? body.itemIds.map((entry) => String(entry ?? "")).filter(Boolean)
      : [];
    if (itemIds.length === 0) throw ApiError.badRequest("Elige al menos un ítem.");

    const rawNetwork = trimmed(body.network, "FACEBOOK") as SocialNetwork;
    const network = NETWORKS.includes(rawNetwork) ? rawNetwork : "FACEBOOK";
    const hashtagsRaw = trimmed(body.hashtags);

    try {
      const text = await buildSocialPost({
        itemIds,
        network,
        header: trimmed(body.header),
        footer: trimmed(body.footer),
        aiPolish: body.aiPolish === true || body.aiPolish === "on" || body.aiPolish === "true",
        extraHashtags: hashtagsRaw ? hashtagsRaw.split(/\s+/).filter(Boolean) : [],
      });

      const asset = await db.generatedAsset.create({
        data: {
          type: "SOCIAL_POST",
          textContent: text,
          itemIds,
          createdById: user.id,
        },
      });

      return apiJson({ id: asset.id, text });
    } catch (error) {
      throw ApiError.badRequest(
        error instanceof Error ? error.message : "No pudimos generar la publicación.",
      );
    }
  });
}
