import { db } from "@/lib/db";
import { requirePermission, can } from "@/lib/auth-helpers";
import { PageHeader, EmptyState } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { saveSupplierAction, deleteSupplierAction } from "@/app/admin/proveedores/actions";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  const user = await requirePermission("CATALOG_READ");
  const canWrite = can(user, "CATALOG_WRITE");

  const suppliers = await db.supplier.findMany({
    include: { _count: { select: { items: true } } },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Proveedores"
        description="Contactos de los proveedores del catálogo. Cada producto puede tener un proveedor asignado desde su ficha."
      />

      {canWrite ? (
        <ActionForm
          action={saveSupplierAction}
          successMessage="Proveedor creado."
          resetOnSuccess
          className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <Label htmlFor="name">Nuevo proveedor</Label>
            <Input id="name" name="name" required placeholder="Ej: Distribuidora Andes" />
          </div>
          <div>
            <Label htmlFor="phone">Teléfono</Label>
            <Input id="phone" name="phone" required placeholder="+53 5555 5555" />
          </div>
          <div className="lg:col-span-2">
            <Label htmlFor="address">Dirección (opcional)</Label>
            <Input id="address" name="address" placeholder="Calle, número, municipio" />
          </div>
          <div className="flex items-end lg:col-span-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <input type="checkbox" name="isActive" defaultChecked className="h-4 w-4" />
              Disponible para asignar
            </label>
          </div>
          <div className="flex items-end">
            <SubmitButton className="w-full" pendingLabel="Agregando…">
              Agregar
            </SubmitButton>
          </div>
        </ActionForm>
      ) : null}

      {suppliers.length === 0 ? (
        <EmptyState
          title="Todavía no hay proveedores"
          description="Registra el primero para poder asignarlo a los productos del catálogo."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {suppliers.map((supplier) => (
            <div key={supplier.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words text-base font-extrabold text-brand-navy">{supplier.name}</p>
                  <p className="mt-0.5 break-words text-xs text-slate-500">
                    {supplier.phone}
                    {supplier.address ? ` · ${supplier.address}` : ""}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {supplier._count.items} {supplier._count.items === 1 ? "producto" : "productos"}
                  </p>
                </div>
                <Badge tone={supplier.isActive ? "green" : "slate"} className="shrink-0">
                  {supplier.isActive ? "Disponible" : "Oculto"}
                </Badge>
              </div>

              {canWrite ? (
                <>
                  <ActionForm
                    action={saveSupplierAction}
                    successMessage="Proveedor actualizado."
                    className="mt-4 space-y-3"
                  >
                    <input type="hidden" name="id" value={supplier.id} />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input name="name" defaultValue={supplier.name} required aria-label="Nombre" />
                      <Input name="phone" defaultValue={supplier.phone} required aria-label="Teléfono" />
                    </div>
                    <Input
                      name="address"
                      defaultValue={supplier.address ?? ""}
                      placeholder="Dirección (opcional)"
                      aria-label="Dirección"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          name="isActive"
                          defaultChecked={supplier.isActive}
                          className="h-4 w-4"
                        />
                        Disponible
                      </label>
                      <SubmitButton size="sm" variant="outline" pendingLabel="Guardando…">
                        Guardar
                      </SubmitButton>
                    </div>
                  </ActionForm>

                  <ActionForm
                    action={deleteSupplierAction}
                    successMessage="Proveedor eliminado."
                    className="mt-2"
                  >
                    <input type="hidden" name="id" value={supplier.id} />
                    <ConfirmSubmit
                      confirmMessage={`¿Eliminar el proveedor "${supplier.name}"? Si tiene productos asignados, se ocultará en lugar de borrarse.`}
                      pendingLabel="Eliminando…"
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50"
                    >
                      {supplier._count.items > 0 ? "Ocultar" : "Eliminar"}
                    </ConfirmSubmit>
                  </ActionForm>
                </>
              ) : (
                <p className="mt-3 text-xs text-slate-500">
                  {supplier.isActive ? "Disponible para asignar." : "Oculto: no aparece al editar productos."}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
