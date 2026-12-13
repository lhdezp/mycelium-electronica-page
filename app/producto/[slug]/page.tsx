import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicItem } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";
import { ItemDetail } from "@/components/catalog/item-detail";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const [item, settings] = await Promise.all([getPublicItem(slug), getSettings()]);
  if (!item) return { title: "Producto no encontrado" };
  return {
    title: item.name,
    description:
      item.description ?? `Producto disponible en ${settings.businessName}.`,
  };
}

export default async function ProductPage({ params }: Params) {
  const { slug } = await params;
  const item = await getPublicItem(slug);

  if (!item || item.kind !== "PRODUCT") notFound();

  return <ItemDetail item={item} />;
}
