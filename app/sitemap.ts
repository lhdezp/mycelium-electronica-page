import type { MetadataRoute } from "next";
import { db } from "@/lib/db";

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://myceliumelectronica.com";

// Regenerate hourly so new catalog items show up without a redeploy.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${baseUrl}/carrito`, changeFrequency: "monthly", priority: 0.3 },
  ];

  try {
    const items = await db.catalogItem.findMany({
      where: { isActive: true, category: { isActive: true } },
      select: { slug: true, kind: true, updatedAt: true },
    });

    for (const item of items) {
      const section = item.kind === "PRODUCT" ? "producto" : "servicio";
      entries.push({
        url: `${baseUrl}/${section}/${item.slug}`,
        lastModified: item.updatedAt,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }
  } catch {
    // If the database is unavailable during generation, keep the static entries.
  }

  return entries;
}
