import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicItem } from "@/lib/catalog";
import { ItemDetail } from "@/components/catalog/item-detail";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const item = await getPublicItem(slug);
  if (!item) return { title: "Servicio no encontrado" };
  return {
    title: item.name,
    description: item.description ?? `Servicio técnico de Mycelium Electrónica.`,
  };
}

export default async function ServicePage({ params }: Params) {
  const { slug } = await params;
  const item = await getPublicItem(slug);

  if (!item || item.kind !== "SERVICE") notFound();

  return <ItemDetail item={item} />;
}
