import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { saveLocationAction, deleteLocationAction } from "@/app/admin/sedes/actions";

export const dynamic = "force-dynamic";

export default async function LocationsPage() {
  await requirePermission("LOCATIONS_MANAGE");

  const locations = await db.location.findMany({
    include: {
      _count: { select: { inventory: true, sales: true, userAccess: true } },
    },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sedes"
        description="Cada sede tiene su propio inventario y sus ventas. Los usuarios solo operan en las sedes que tengan asignadas."
      />

      <form
        action={saveLocationAction}
        className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="lg:col-span-2">
          <Label htmlFor="name">Nombre de la sede</Label>
          <Input id="name" name="name" required placeholder="Sede Central" />
        </div>
        <div>
          <Label htmlFor="phone">Teléfono</Label>
          <Input id="phone" name="phone" placeholder="+54 9 11..." />
        </div>
        <div>
          <Label htmlFor="hours">Horarios</Label>
          <Input id="hours" name="hours" placeholder="Lun a vie 9 a 18 h" />
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <Label htmlFor="address">Dirección</Label>
          <Input id="address" name="address" placeholder="Calle 123, Ciudad" />
        </div>
        <div className="flex items-end">
          <Button type="submit" className="w-full">
            Agregar sede
          </Button>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 lg:col-span-4">
          <input type="checkbox" name="isActive" defaultChecked className="h-4 w-4" />
          Sede activa
        </label>
      </form>

      <div className="grid gap-4 md:grid-cols-2">
        {locations.map((location) => (
          <div key={location.id} className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words text-base font-extrabold text-brand-navy">{location.name}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {location._count.inventory} ítems de inventario · {location._count.sales} ventas ·{" "}
                  {location._count.userAccess} usuarios
                </p>
              </div>
              <Badge tone={location.isActive ? "green" : "slate"} className="shrink-0">
                {location.isActive ? "Activa" : "Inactiva"}
              </Badge>
            </div>

            <form action={saveLocationAction} className="mt-4 space-y-3">
              <input type="hidden" name="id" value={location.id} />
              <Input name="name" defaultValue={location.name} required />
              <Input name="address" defaultValue={location.address ?? ""} placeholder="Dirección" />
              <div className="grid gap-3 sm:grid-cols-2">
                <Input name="phone" defaultValue={location.phone ?? ""} placeholder="Teléfono" />
                <Input name="hours" defaultValue={location.hours ?? ""} placeholder="Horarios" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <input
                    type="checkbox"
                    name="isActive"
                    defaultChecked={location.isActive}
                    className="h-4 w-4"
                  />
                  Activa
                </label>
                <div className="flex gap-2">
                  <Button type="submit" size="sm" variant="outline">
                    Guardar
                  </Button>
                  <ConfirmSubmit
                    confirmMessage={`¿Eliminar la sede "${location.name}"? Si tiene ventas o inventario se desactivará en lugar de borrarse.`}
                    size="sm"
                    variant="ghost"
                    formAction={deleteLocationAction}
                    className="text-red-600 hover:bg-red-50"
                  >
                    Eliminar
                  </ConfirmSubmit>
                </div>
              </div>
            </form>
          </div>
        ))}
      </div>
    </div>
  );
}
