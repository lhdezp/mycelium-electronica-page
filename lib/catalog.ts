import "server-only";
import { db } from "@/lib/db";
import { bestDiscountFor, type DiscountWithItems } from "@/lib/discounts";
import type { CatalogItemView, CategoryView, PublicCatalog } from "@/types/catalog";

function priceFor(itemPrice: number, discount: ReturnType<typeof bestDiscountFor>) {
  return Math.max(0, itemPrice - (discount?.amountCents ?? 0));
}

async function discountGroups(): Promise<DiscountWithItems[]> {
  return db.discountGroup.findMany({
    where: {
      isActive: true,
      OR: [{ startsAt: null }, { startsAt: { lte: new Date() } }],
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: new Date() } }] }],
    },
    include: { items: true },
    orderBy: { priority: "desc" },
  });
}

export async function getPublicCatalog(): Promise<PublicCatalog> {
  const [categories, items, groups] = await Promise.all([
    db.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    }),
    db.catalogItem.findMany({
      where: { isActive: true, category: { isActive: true } },
      include: {
        category: true,
        images: { orderBy: { sortOrder: "asc" }, take: 1 },
        locations: { where: { location: { isActive: true } } },
        inventory: { where: { location: { isActive: true } } },
      },
      orderBy: [{ isFeatured: "desc" }, { name: "asc" }],
    }),
    discountGroups(),
  ]);

  const views: CatalogItemView[] = items.map((item) => {
    const discount = bestDiscountFor(item.id, item.priceCents, 1, groups);
    const stock = item.inventory.reduce((sum, entry) => sum + entry.quantity, 0);
    const availableAtLocation =
      item.locations.length === 0 || item.locations.some((entry) => entry.isAvailable);
    return {
      id: item.id,
      kind: item.kind,
      name: item.name,
      slug: item.slug,
      sku: item.sku,
      description: item.description,
      priceCents: priceFor(item.priceCents, discount),
      originalPriceCents: item.priceCents,
      discountCents: discount?.amountCents ?? 0,
      discountLabel: discount ? `${discount.name} (-${discount.type === "PERCENT" ? `${discount.value}%` : "descuento"})` : null,
      imageUrl: item.images[0]?.url ?? null,
      categoryId: item.categoryId,
      categoryName: item.category.name,
      categorySlug: item.category.slug,
      isFeatured: item.isFeatured,
      durationMinutes: item.durationMinutes,
      warrantyDays: item.warrantyDays,
      stock,
      inStock: item.kind === "SERVICE" ? true : availableAtLocation && stock > 0,
    };
  });

  const categoryViews: CategoryView[] = categories.map((category) => ({
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
    items: views.filter((item) => item.categoryId === category.id),
  }));

  return {
    categories: categoryViews,
    items: views,
    featured: views.filter((item) => item.isFeatured).slice(0, 6),
  };
}

export async function getPublicItem(slug: string): Promise<CatalogItemView | null> {
  const item = await db.catalogItem.findFirst({
    where: { slug, isActive: true, category: { isActive: true } },
    include: {
      category: true,
      images: { orderBy: { sortOrder: "asc" } },
      locations: { where: { location: { isActive: true } } },
      inventory: { where: { location: { isActive: true } } },
    },
  });

  if (!item) return null;

  const groups = await discountGroups();
  const discount = bestDiscountFor(item.id, item.priceCents, 1, groups);
  const stock = item.inventory.reduce((sum, entry) => sum + entry.quantity, 0);
  const availableAtLocation =
    item.locations.length === 0 || item.locations.some((entry) => entry.isAvailable);

  return {
    id: item.id,
    kind: item.kind,
    name: item.name,
    slug: item.slug,
    sku: item.sku,
    description: item.description,
    priceCents: priceFor(item.priceCents, discount),
    originalPriceCents: item.priceCents,
    discountCents: discount?.amountCents ?? 0,
    discountLabel: discount ? `${discount.name} (-${discount.type === "PERCENT" ? `${discount.value}%` : "descuento"})` : null,
    imageUrl: item.images[0]?.url ?? null,
    categoryId: item.categoryId,
    categoryName: item.category.name,
    categorySlug: item.category.slug,
    isFeatured: item.isFeatured,
    durationMinutes: item.durationMinutes,
    warrantyDays: item.warrantyDays,
    stock,
    inStock: item.kind === "SERVICE" ? true : availableAtLocation && stock > 0,
  };
}
