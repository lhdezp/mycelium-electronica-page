import Image from "next/image";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/admin/shared";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { ActionForm } from "@/components/forms/action-form";
import { ImageGenerator } from "@/app/admin/imagenes/image-generator";
import { deleteGeneratedAssetAction } from "@/app/admin/imagenes/actions";

export const dynamic = "force-dynamic";

export default async function ImagesPage() {
  const user = await requirePermission("IMAGES_GENERATE");
  const assets = await db.generatedAsset.findMany({
    where: { type: "PROMO_IMAGE", createdById: user.id },
    orderBy: { createdAt: "desc" },
    take: 8,
  });

  const imageConfigs = await db.aiProviderConfig.findMany({
    where: { isEnabled: true, apiKeyCipher: { not: null }, models: { some: { capability: "IMAGE" } } },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      label: true,
      provider: true,
      models: {
        where: { capability: "IMAGE" },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        select: { modelId: true, isDefault: true },
      },
    },
  });

  const imageProviders = imageConfigs.map((config) => ({
    configId: config.id,
    label: config.label,
    provider: config.provider,
    modelIds: config.models.map((model) => model.modelId),
    defaultModelId: config.models.find((model) => model.isDefault)?.modelId ?? config.models[0]?.modelId,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Imágenes promocionales"
        description="Genera piezas visuales con IA, opcionalmente a partir de una imagen guía. Se guardan en Cloudinary."
      />

      <ImageGenerator imageProviders={imageProviders} />

      {assets.length > 0 ? (
        <section>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-[0.16em] text-slate-500">
            Generadas recientemente
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {assets.map((asset) => (
              <div key={asset.id} className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                {asset.resultUrl ? (
                  <div className="relative aspect-square bg-brand-mist">
                    <Image
                      src={asset.resultUrl}
                      alt={asset.prompt ?? "Imagen generada"}
                      fill
                      sizes="(max-width: 768px) 50vw, 25vw"
                      className="object-cover"
                    />
                  </div>
                ) : null}
                <div className="flex items-start justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-[11px] text-slate-500">{asset.prompt}</p>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {new Intl.DateTimeFormat("es-419", { dateStyle: "short" }).format(asset.createdAt)}
                    </p>
                  </div>
                  <ActionForm action={deleteGeneratedAssetAction} successMessage="Imagen eliminada." className="shrink-0">
                    <input type="hidden" name="id" value={asset.id} />
                    <ConfirmSubmit
                      confirmMessage="¿Eliminar esta imagen generada? También se borra de Cloudinary."
                      pendingLabel="Eliminando…"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[11px] text-red-600 hover:bg-red-50"
                    >
                      Eliminar
                    </ConfirmSubmit>
                  </ActionForm>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
