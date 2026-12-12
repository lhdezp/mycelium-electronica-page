import Image from "next/image";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader, EmptyState } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { ActionForm } from "@/components/forms/action-form";
import { AnnouncementForm } from "@/app/admin/anuncios/announcement-form";
import { deleteAnnouncementAction } from "@/app/admin/anuncios/actions";

export const dynamic = "force-dynamic";

export default async function AnnouncementsPage() {
  await requirePermission("CATALOG_WRITE");

  const announcements = await db.announcement.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Anuncios de la página principal"
        description="Las imágenes rotan en el carrusel de la página principal sin texto encima. Al hacer click, cada anuncio abre su propia página con el título, el detalle y un botón de WhatsApp."
      />

      <details className="rounded-2xl border border-slate-200 bg-white">
        <summary className="cursor-pointer px-5 py-4 text-sm font-extrabold text-brand-navy">
          Nuevo anuncio
        </summary>
        <div className="border-t border-slate-100 p-5">
          <AnnouncementForm />
        </div>
      </details>

      {announcements.length === 0 ? (
        <EmptyState
          title="Todavía no hay anuncios"
          description="Crea el primero para que aparezca en la página principal."
        />
      ) : (
        <div className="space-y-4">
          {announcements.map((announcement) => (
            <div
              key={announcement.id}
              className="rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4">
                  <Image
                    src={announcement.imageUrl}
                    alt={announcement.title}
                    width={112}
                    height={64}
                    className="h-16 w-28 shrink-0 rounded-lg border border-slate-200 object-cover"
                  />
                  <div className="min-w-0">
                    <p className="break-words text-sm font-extrabold text-brand-navy">
                      {announcement.title}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Orden {announcement.sortOrder}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge tone={announcement.isActive ? "green" : "red"}>
                    {announcement.isActive ? "Visible" : "Oculto"}
                  </Badge>
                  <ActionForm action={deleteAnnouncementAction} successMessage="Anuncio eliminado.">
                    <input type="hidden" name="id" value={announcement.id} />
                    <ConfirmSubmit
                      confirmMessage={`¿Eliminar el anuncio "${announcement.title}"?`}
                      pendingLabel="Eliminando…"
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50"
                    >
                      Eliminar
                    </ConfirmSubmit>
                  </ActionForm>
                </div>
              </div>

              <details className="mt-4">
                <summary className="cursor-pointer text-xs font-bold text-brand-blue">
                  Editar
                </summary>
                <div className="mt-4 rounded-xl border border-slate-200 p-4">
                  <AnnouncementForm
                    announcement={{
                      id: announcement.id,
                      title: announcement.title,
                      details: announcement.details,
                      imageUrl: announcement.imageUrl,
                      publicId: announcement.publicId,
                      sortOrder: announcement.sortOrder,
                      isActive: announcement.isActive,
                    }}
                  />
                </div>
              </details>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
