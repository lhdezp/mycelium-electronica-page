import { db } from "@/lib/db";
import { requirePermission, can } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { saveCategoryAction, deleteCategoryAction, deleteCategoryCascadeAction } from "@/app/admin/categorias/actions";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const user = await requirePermission("CATALOG_READ");
  const canWrite = can(user, "CATALOG_WRITE");

  const categories = await db.category.findMany({
    include: { _count: { select: { items: true } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categorías"
        description="Agrupa productos y servicios. El orden se usa en los filtros del catálogo público."
      />

      {canWrite ? (
        <ActionForm
          action={saveCategoryAction}
          successMessage="Categoría creada."
          resetOnSuccess
          className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="lg:col-span-2">
            <Label htmlFor="name">Nueva categoría</Label>
            <Input id="name" name="name" required placeholder="Ej: Reparación" />
          </div>
          <div>
            <Label htmlFor="sortOrder">Orden</Label>
            <Input id="sortOrder" name="sortOrder" type="number" defaultValue={0} />
          </div>
          <div className="flex items-end">
            <SubmitButton className="w-full" pendingLabel="Agregando…">
              Agregar
            </SubmitButton>
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <Label htmlFor="description">Descripción (opcional)</Label>
            <Input id="description" name="description" placeholder="Texto breve para el catálogo" />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 lg:col-span-4">
            <input type="checkbox" name="isActive" defaultChecked className="h-4 w-4" />
            Visible en el catálogo
          </label>
        </ActionForm>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {categories.map((category) => (
          <div key={category.id} className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words text-base font-extrabold text-brand-navy">{category.name}</p>
                <p className="mt-0.5 break-all text-[11px] text-slate-400">
                  {category.slug} · {category._count.items} ítems
                </p>
              </div>
              <Badge tone={category.isActive ? "green" : "slate"} className="shrink-0">
                {category.isActive ? "Activa" : "Oculta"}
              </Badge>
            </div>

            {canWrite ? (
              <>
                <ActionForm
                  action={saveCategoryAction}
                  successMessage="Categoría actualizada."
                  className="mt-4 space-y-3"
                >
                  <input type="hidden" name="id" value={category.id} />
                  <div className="grid gap-3 sm:grid-cols-[1fr_90px]">
                    <Input name="name" defaultValue={category.name} required />
                    <Input
                      name="sortOrder"
                      type="number"
                      defaultValue={category.sortOrder}
                      aria-label="Orden"
                    />
                  </div>
                  <Input
                    name="description"
                    defaultValue={category.description ?? ""}
                    placeholder="Descripción"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                      <input
                        type="checkbox"
                        name="isActive"
                        defaultChecked={category.isActive}
                        className="h-4 w-4"
                      />
                      Activa
                    </label>
                    <SubmitButton size="sm" variant="outline" pendingLabel="Guardando…">
                      Guardar
                    </SubmitButton>
                  </div>
                </ActionForm>

                <ActionForm action={deleteCategoryAction} successMessage="Categoría eliminada." className="mt-2">
                  <input type="hidden" name="id" value={category.id} />
                  <ConfirmSubmit
                    confirmMessage={`¿Eliminar la categoría "${category.name}"? Se conservan sus ítems y su historial. Si tiene ítems, se ocultará en lugar de borrarse.`}
                    pendingLabel="Eliminando…"
                    size="sm"
                    variant="ghost"
                    className="text-red-600 hover:bg-red-50"
                  >
                    {category._count.items > 0 ? "Ocultar" : "Eliminar"}
                  </ConfirmSubmit>
                </ActionForm>

                {category._count.items > 0 ? (
                  <ActionForm action={deleteCategoryCascadeAction} successMessage="Categoría eliminada con sus ítems." className="mt-2">
                    <input type="hidden" name="id" value={category.id} />
                    <ConfirmSubmit
                      confirmMessage={`¿Eliminar la categoría "${category.name}" y sus ${category._count.items} ítem(s)? Los ítems sin ventas ni movimientos se borran; los que tienen historial se desactivan. Las ventas se conservan. No se puede deshacer.`}
                      pendingLabel="Eliminando…"
                      size="sm"
                      variant="danger"
                    >
                      Eliminar con ítems
                    </ConfirmSubmit>
                  </ActionForm>
                ) : null}
              </>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                {category.description ?? "Sin descripción."}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
