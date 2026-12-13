import { db } from "@/lib/db";
import { moneyToNumber } from "@/lib/money";
import { requirePermission } from "@/lib/auth-helpers";
import { getSettings } from "@/lib/settings";
import { slugify } from "@/lib/utils";
import { buildSocialPresets } from "@/lib/social-presets";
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
    getSettings(),
  ]);

  const presets = buildSocialPresets({
    businessName: settings.businessName,
    shortName: settings.shortName,
    tagline: settings.tagline,
    defaultHashtag: settings.defaultHashtag,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Publicaciones para redes"
        description="Elige ítems, aplica un preset y genera el texto con precios y hashtags automáticos. Puedes descargar las imágenes en un ZIP."
      />

      <SocialComposer
        items={items.map((item) => ({
          id: item.id,
          name: item.name,
          price: moneyToNumber(item.price),
          kind: item.kind,
          category: item.category?.name ?? "Sin categoría",
          imageUrl: item.images[0]?.url ?? null,
        }))}
        presets={presets}
        defaultHeader={`${settings.businessName} | ${settings.tagline}`}
        defaultFooter={`Consulta disponibilidad por WhatsApp: ${settings.whatsapp}`}
        defaultHashtags=""
        brandHashtag={settings.defaultHashtag}
        downloadBase={slugify(settings.businessName)}
        currency={settings.currency}
        cupPerUsd={settings.exchangeRateCupPerUsd}
        showUsd={settings.showUsdPrices}
      />
    </div>
  );
}
