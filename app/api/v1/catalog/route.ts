import { absoluteAssetUrl } from "@/lib/api/v1/assets";
import { apiJson, handleApi } from "@/lib/api/v1/http";
import { getPublicCatalog } from "@/lib/catalog";
import { db } from "@/lib/db";
import type { CatalogItemView } from "@/types/catalog";

export const dynamic = "force-dynamic";

function withAbsoluteImage(item: CatalogItemView, origin: string): CatalogItemView {
  return { ...item, imageUrl: absoluteAssetUrl(item.imageUrl, origin) };
}

/**
 * Public storefront snapshot: catalog (categories, items, featured) plus active
 * announcements. Used by the mobile app for the home, catalog, item detail and
 * offline public catalog cache.
 */
export async function GET(request: Request) {
  return handleApi(async () => {
    const origin = new URL(request.url).origin;
    const [catalog, announcements] = await Promise.all([
      getPublicCatalog(),
      db.announcement
        .findMany({
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
          take: 8,
        })
        .catch(() => []),
    ]);

    const items = catalog.items.map((item) => withAbsoluteImage(item, origin));
    const byId = new Map(items.map((item) => [item.id, item]));

    return apiJson({
      categories: catalog.categories.map((category) => ({
        ...category,
        items: category.items.map((item) => byId.get(item.id) ?? withAbsoluteImage(item, origin)),
      })),
      items,
      featured: catalog.featured.map((item) => byId.get(item.id) ?? withAbsoluteImage(item, origin)),
      announcements: announcements.map((announcement) => ({
        id: announcement.id,
        title: announcement.title,
        details: announcement.details,
        imageUrl: absoluteAssetUrl(announcement.imageUrl, origin) ?? announcement.imageUrl,
      })),
    });
  });
}
