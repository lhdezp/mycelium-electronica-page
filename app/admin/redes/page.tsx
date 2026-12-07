import { db } from "@/lib/db";
import { moneyToNumber } from "@/lib/money";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/admin/shared";
import { SocialComposer } from "@/app/admin/redes/social-composer";

export const dynamic = "force-dynamic";

export default async function SocialPage() {
  await requirePermission("SOCIAL_GENERATE");

  const [items, settings] = await Promise.all([
    db.catalogItem.findMany({
      where: { isActive: true },
      include: { category: true, images: { orderBy: { sortOrder: "asc" }, take: 1 } },
      orderBy: [{ isFeatured: "desc" }, { name: "asc" }],
      take: 120,
    }),
    db.businessSettings.findUnique({ where: { id: "singleton" } }),
  ]);

  const businessName = settings?.businessName ?? "Mycelium Electrónica";
  const tagline = settings?.tagline ?? "Tecnología que resuelve.";
  const whatsapp = settings?.whatsapp ?? "";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Publicaciones para redes"
        description="Elegí ítems, aplicá un preset y generá el texto con precios y hashtags automáticos. Podés descargar las imágenes en un ZIP."
      />

      <SocialComposer
        items={items.map((item) => ({
          id: item.id,
          name: item.name,
          price: moneyToNumber(item.price),
          kind: item.kind,
          category: item.category.name,
          imageUrl: item.images[0]?.url ?? null,
        }))}
        defaultHeader={`${businessName} | ${tagline}`}
        defaultFooter={`Consultá disponibilidad por WhatsApp: ${whatsapp}`}
        defaultHashtags="#MyceliumElectronica"
        currency={settings?.currency ?? "CUP"}
        cupPerUsd={settings?.exchangeRateCupPerUsd ?? 1}
        showUsd={settings?.showUsdPrices ?? true}
      />
    </div>
  );
}
