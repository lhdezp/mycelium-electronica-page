export type CatalogItemView = {
  id: string;
  kind: "PRODUCT" | "SERVICE";
  name: string;
  slug: string;
  sku: string;
  description: string | null;
  priceCents: number;
  originalPriceCents: number;
  discountCents: number;
  discountLabel: string | null;
  imageUrl: string | null;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  isFeatured: boolean;
  durationMinutes: number | null;
  warrantyDays: number | null;
  stock: number;
  inStock: boolean;
};

export type CategoryView = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  items: CatalogItemView[];
};

export type PublicCatalog = {
  categories: CategoryView[];
  items: CatalogItemView[];
  featured: CatalogItemView[];
};
