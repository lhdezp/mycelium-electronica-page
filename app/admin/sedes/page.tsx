import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  saveLocationAction,
  deleteLocationAction,
  transferLocationStockAction,
} from "@/app/admin/sedes/actions";

export const dynamic = "force-dynamic";

const TRANSFER_ALERTS: Record<string, { className: string; text: string }> = {
  ok: {
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
    text: "Transferencia completada. La sede origen quedó vacía; podés desactivarla o eliminarla cuando quieras.",
  },
  no_stock: {
    className: "border-amber-200 bg-amber-50 text-amber-800",
    text: "La sede origen no tiene stock para transferir.",
  },
  same_location: {
    className: "border-amber-200 bg-amber-50 text-amber-800",
    text: "Elegí una sede distinta como destino.",
  },
  missing_location: {
    className: "border-red-200 bg-red-50 text-red-700",
    text: "No encontramos alguna de las sedes. Recargá la página e intentá de nuevo.",
  },
  conflict: {
    className: "border-amber-200 bg-amber-50 text-amber-800",
    text: "Otro usuario modificó el stock al mismo tiempo. Reintentá.",
  },
  invalid: {
    className: "border-amber-200 bg-amber-50 text-amber-800",
    text: "Elegí una sede destino antes de transferir.",
  },
  error: {
    className: "border-red-200 bg-red-50 text-red-700",
    text: "No pudimos completar la transferencia. Revisá el inventario y reintentá.",
  },
};

export default async function LocationsPage({
  searchParams,
}: {
  searchParams: Promise<{ transfer?: string; items?: string; units?: string }>;
}) {
  await requirePermission("LOCATIONS_MANAGE");
  const { transfer, items, units } = await searchParams;

  const locations = await db.location.findMany({
    include: {
      inventory: { select: { quantity: true } },
      _count: { select: { sales: true, userAccess: true } },
    },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

  const transferAlert = transfer ? (TRANSFER_ALERTS[transfer] ?? null) : null;
  const transferResult =
    transfer === "ok" ? ` Se movieron ${units ?? "0"} unidades (${items ?? "0"} productos).` : "";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sedes"
        description="Cada sede tiene su propio inventario y sus ventas. Los usuarios solo operan en las sedes que tengan asignadas."
      />

      {transferAlert ? (
        <div
          className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${transferAlert.className}`}
        >
          {transferAlert.text}
          {transferResult}
        </div>
      ) : null}

      <ActionForm
        action={saveLocationAction}
        successMessage="Sede creada."
        resetOnSuccess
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
          <SubmitButton className="w-full" pendingLabel="Agregando…">
            Agregar sede
          </SubmitButton>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 lg:col-span-4">
          <input type="checkbox" name="isActive" defaultChecked className="h-4 w-4" />
          Sede activa
        </label>
      </ActionForm>

      <div className="grid gap-4 md:grid-cols-2">
        {locations.map((location) => {
          const transferTargets = locations.filter(
            (entry) => entry.id !== location.id && entry.isActive,
          );
          const locationUnits = location.inventory.reduce(
            (sum, entry) => sum + entry.quantity,
            0,
          );

          return (
            <div key={location.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words text-base font-extrabold text-brand-navy">{location.name}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {locationUnits} unidades en stock · {location._count.sales} ventas ·{" "}
                    {location._count.userAccess} usuarios
                  </p>
                </div>
                <div className="flex flex-col gap-2 shrink-0">
                  <Badge tone={location.isActive ? "green" : "slate"}>
                    {location.isActive ? "Activa" : "Inactiva"}
                  </Badge>
                  <a
                    href={`/admin/sedes/${location.id}/analytics`}
                    className="inline-flex h-7 items-center rounded-lg border border-blue-200 bg-blue-50 px-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
                  >
                    Ver análisis
                  </a>
                </div>
              </div>

              <ActionForm
                action={saveLocationAction}
                successMessage="Sede actualizada."
                className="mt-4 space-y-3"
              >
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
                  <SubmitButton size="sm" variant="outline" pendingLabel="Guardando…">
                    Guardar
                  </SubmitButton>
                </div>
              </ActionForm>

              <ActionForm action={deleteLocationAction} successMessage="Sede eliminada." className="mt-2">
                <input type="hidden" name="id" value={location.id} />
                <ConfirmSubmit
                  confirmMessage={`¿Eliminar la sede "${location.name}"? Se conservan sus ventas y movimientos. Si tiene historial o stock, se desactivará en lugar de borrarse.`}
                  pendingLabel="Eliminando…"
                  size="sm"
                  variant="ghost"
                  className="text-red-600 hover:bg-red-50"
                >
                  Eliminar
                </ConfirmSubmit>
              </ActionForm>

              {transferTargets.length > 0 ? (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <form
                    action={transferLocationStockAction}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <input type="hidden" name="fromId" value={location.id} />
                    <label
                      htmlFor={`to-${location.id}`}
                      className="text-xs font-semibold text-slate-600"
                    >
                      Transferir stock a
                    </label>
                    <select
                      id={`to-${location.id}`}
                      name="toId"
                      required
                      defaultValue=""
                      className="h-9 rounded-lg border border-slate-200 px-2 text-xs"
                    >
                      <option value="" disabled>
                        Elegí sede destino
                      </option>
                      {transferTargets.map((target) => (
                        <option key={target.id} value={target.id}>
                          {target.name}
                        </option>
                      ))}
                    </select>
                    <ConfirmSubmit
                      confirmMessage={`¿Mover todo el stock de "${location.name}" a la sede elegida? Se registrarán los movimientos de transferencia.`}
                      validateFirst
                      pendingLabel="Transfiriendo…"
                      size="sm"
                      variant="navy"
                    >
                      Transferir
                    </ConfirmSubmit>
                  </form>
                  <p className="mt-2 text-[11px] text-slate-400">
                    Mueve todas las unidades a la sede destino. Después podés desactivar o eliminar
                    esta sede.
                  </p>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
