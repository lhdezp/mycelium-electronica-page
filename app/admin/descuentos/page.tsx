import { db } from "@/lib/db";
import { requirePermission, can } from "@/lib/auth-helpers";
import { PageHeader, EmptyState } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatMoney } from "@/lib/money";
import { saveDiscountAction, deleteDiscountAction } from "@/app/admin/descuentos/actions";

export const dynamic = "force-dynamic";

function toInputDate(date: Date | null) {
  if (!date) return "";
  return date.toISOString().slice(0, 10);
}

export default async function DiscountsPage() {
  const user = await requirePermission("CATALOG_READ");
  const canWrite = can(user, "CATALOG_WRITE");

  const [groups, items] = await Promise.all([
    db.discountGroup.findMany({
      include: { items: { include: { item: true } } },
      orderBy: [{ isActive: "desc" }, { priority: "desc" }],
    }),
    db.catalogItem.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, price: true, kind: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Descuentos"
        description="Los grupos se aplican automáticamente sobre los ítems asociados. Si hay varios vigentes, se toma el de mayor beneficio."
      />

      {canWrite ? (
        <ActionForm
          action={saveDiscountAction}
          successMessage="Descuento creado."
          resetOnSuccess
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <h2 className="text-sm font-extrabold text-brand-navy">Nuevo grupo de descuento</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2">
              <Label htmlFor="name">Nombre</Label>
              <Input id="name" name="name" required placeholder="Ej: Promo servicios" />
            </div>
            <div>
              <Label htmlFor="type">Tipo</Label>
              <Select id="type" name="type" defaultValue="PERCENT">
                <option value="PERCENT">Porcentaje</option>
                <option value="FIXED">Monto fijo (pesos)</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="value">Valor</Label>
              <Input id="value" name="value" type="number" min={0} step="0.01" required placeholder="10" />
            </div>
            <div>
              <Label htmlFor="minQuantity">Cantidad mínima</Label>
              <Input id="minQuantity" name="minQuantity" type="number" min={1} defaultValue={1} />
            </div>
            <div>
              <Label htmlFor="priority">Prioridad</Label>
              <Input id="priority" name="priority" type="number" defaultValue={0} />
            </div>
            <div>
              <Label htmlFor="startsAt">Desde</Label>
              <Input id="startsAt" name="startsAt" type="date" />
            </div>
            <div>
              <Label htmlFor="endsAt">Hasta</Label>
              <Input id="endsAt" name="endsAt" type="date" />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Label htmlFor="description">Descripción</Label>
              <Textarea id="description" name="description" rows={2} />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <input type="checkbox" name="isActive" defaultChecked className="h-4 w-4" />
            Activo
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <input type="checkbox" name="stackable" className="h-4 w-4" />
            Acumulable con otros descuentos
          </label>

          <fieldset>
            <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
              Ítems alcanzados
            </legend>
            <div className="grid max-h-56 grid-cols-1 gap-1 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <label
                  key={item.id}
                  className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <input type="checkbox" name="itemIds" value={item.id} className="h-3.5 w-3.5" />
                  <span className="truncate">{item.name}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <SubmitButton pendingLabel="Creando…">Crear descuento</SubmitButton>
        </ActionForm>
      ) : null}

      {groups.length === 0 ? (
        <EmptyState
          title="Sin descuentos configurados"
          description="Crea un grupo y asocia los productos o servicios que quieras promocionar."
        />
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <div key={group.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="break-words text-base font-extrabold text-brand-navy">{group.name}</p>
                    <Badge tone={group.isActive ? "green" : "slate"}>
                      {group.isActive ? "Activo" : "Inactivo"}
                    </Badge>
                    <Badge tone="blue">
                      {group.type === "PERCENT"
                        ? `${group.value}%`
                        : formatMoney(group.value)}
                    </Badge>
                    {group.stackable ? <Badge tone="amber">Acumulable</Badge> : null}
                  </div>
                  {group.description ? (
                    <p className="mt-1 break-words text-xs text-slate-500">{group.description}</p>
                  ) : null}
                  <p className="mt-2 text-[11px] text-slate-400">
                    Mínimo {group.minQuantity} · Prioridad {group.priority}
                    {group.startsAt ? ` · Desde ${toInputDate(group.startsAt)}` : ""}
                    {group.endsAt ? ` · Hasta ${toInputDate(group.endsAt)}` : ""}
                  </p>
                </div>
                {canWrite ? (
                  <ActionForm action={deleteDiscountAction} successMessage="Descuento eliminado.">
                    <input type="hidden" name="id" value={group.id} />
                    <ConfirmSubmit
                      confirmMessage={`¿Eliminar el descuento "${group.name}"?`}
                      pendingLabel="Eliminando…"
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50"
                    >
                      Eliminar
                    </ConfirmSubmit>
                  </ActionForm>
                ) : null}
              </div>

              <p className="mt-3 text-xs font-semibold text-slate-500">
                {group.items.length} ítems:{" "}
                {group.items.map((entry) => entry.item.name).join(", ") || "ninguno"}
              </p>

              {canWrite ? (
                <ActionForm
                  action={saveDiscountAction}
                  successMessage="Descuento actualizado."
                  className="mt-4 space-y-3 border-t border-slate-100 pt-4"
                >
                  <input type="hidden" name="id" value={group.id} />
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Input name="name" defaultValue={group.name} />
                    <Select name="type" defaultValue={group.type}>
                      <option value="PERCENT">Porcentaje</option>
                      <option value="FIXED">Monto fijo</option>
                    </Select>
                    <Input name="value" type="number" step="0.01" defaultValue={Number(group.value)} />
                    <Input name="minQuantity" type="number" defaultValue={group.minQuantity} />
                    <Input name="priority" type="number" defaultValue={group.priority} />
                    <Input
                      name="startsAt"
                      type="date"
                      defaultValue={toInputDate(group.startsAt)}
                    />
                    <Input name="endsAt" type="date" defaultValue={toInputDate(group.endsAt)} />
                    <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          name="isActive"
                          defaultChecked={group.isActive}
                          className="h-3.5 w-3.5"
                        />
                        Activo
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          name="stackable"
                          defaultChecked={group.stackable}
                          className="h-3.5 w-3.5"
                        />
                        Acumulable
                      </label>
                    </div>
                  </div>
                  <Textarea
                    name="description"
                    rows={2}
                    defaultValue={group.description ?? ""}
                    placeholder="Descripción interna del descuento"
                  />
                  <div className="grid max-h-40 grid-cols-1 gap-1 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((item) => {
                      const checked = group.items.some((entry) => entry.itemId === item.id);
                      return (
                        <label
                          key={item.id}
                          className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            name="itemIds"
                            value={item.id}
                            defaultChecked={checked}
                            className="h-3.5 w-3.5"
                          />
                          <span className="truncate">{item.name}</span>
                        </label>
                      );
                    })}
                  </div>
                  <SubmitButton size="sm" variant="outline" pendingLabel="Guardando…">
                    Guardar cambios
                  </SubmitButton>
                </ActionForm>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
