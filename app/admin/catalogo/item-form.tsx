"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { saveItemAction, type ItemFormState } from "@/app/admin/catalogo/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ImageUploadField } from "@/app/admin/catalogo/image-upload-field";

type ItemData = {
  id: string;
  kind: "PRODUCT" | "SERVICE";
  name: string;
  sku: string;
  categoryId: string;
  description: string | null;
  priceCents: number;
  costCents: number;
  taxRate: number;
  durationMinutes: number | null;
  warrantyDays: number | null;
  isActive: boolean;
  isFeatured: boolean;
  imageUrl: string | null;
};

const initialState: ItemFormState = {};

export function ItemForm({
  categories,
  item,
  readOnly = false,
}: {
  categories: { id: string; name: string }[];
  item?: ItemData;
  readOnly?: boolean;
}) {
  const [state, formAction, pending] = useActionState(saveItemAction, initialState);

  return (
    <form action={readOnly ? undefined : formAction} className="space-y-6">
      <fieldset disabled={readOnly} className="space-y-6 disabled:opacity-80">
        {item ? <input type="hidden" name="id" value={item.id} /> : null}

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-extrabold text-brand-navy">Datos principales</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="name">Nombre</Label>
            <Input
              id="name"
              name="name"
              defaultValue={item?.name ?? ""}
              required
              placeholder="SSD NVMe 1 TB"
            />
          </div>
          <div>
            <Label htmlFor="kind">Tipo</Label>
            <Select id="kind" name="kind" defaultValue={item?.kind ?? "PRODUCT"}>
              <option value="PRODUCT">Producto</option>
              <option value="SERVICE">Servicio</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="sku">SKU</Label>
            <Input
              id="sku"
              name="sku"
              defaultValue={item?.sku ?? ""}
              required
              placeholder="PRD-SSD-1TB"
            />
          </div>
          <div>
            <Label htmlFor="categoryId">Categoría</Label>
            <Select id="categoryId" name="categoryId" defaultValue={item?.categoryId ?? ""} required>
              <option value="">Elegí una categoría</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label>Imagen del ítem</Label>
            <ImageUploadField defaultValue={item?.imageUrl} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="description">Descripción</Label>
            <Textarea
              id="description"
              name="description"
              rows={4}
              defaultValue={item?.description ?? ""}
              placeholder="Detalle técnico, compatibilidad, qué incluye..."
            />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-extrabold text-brand-navy">Precios y garantía</h2>
        <p className="mt-1 text-xs text-slate-500">
          Podés cargar el precio en CUP o USD. Si elegís USD, se convierte a CUP con la equivalencia
          configurada en Ajustes y se guarda en CUP.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Label htmlFor="price">Precio de venta</Label>
            <Input
              id="price"
              name="price"
              inputMode="decimal"
              defaultValue={item ? (item.priceCents / 100).toFixed(2) : ""}
              required
              placeholder="1200"
            />
          </div>
          <div>
            <Label htmlFor="priceCurrency">Moneda del precio</Label>
            <Select id="priceCurrency" name="priceCurrency" defaultValue="CUP">
              <option value="CUP">CUP</option>
              <option value="USD">USD</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="cost">Costo</Label>
            <Input
              id="cost"
              name="cost"
              inputMode="decimal"
              defaultValue={item ? (item.costCents / 100).toFixed(2) : "0"}
              placeholder="850"
            />
          </div>
          <div>
            <Label htmlFor="taxRate">IVA (%)</Label>
            <Input
              id="taxRate"
              name="taxRate"
              type="number"
              min={0}
              max={100}
              defaultValue={item?.taxRate ?? 0}
            />
          </div>
          <div>
            <Label htmlFor="durationMinutes">Duración (min)</Label>
            <Input
              id="durationMinutes"
              name="durationMinutes"
              type="number"
              min={0}
              defaultValue={item?.durationMinutes ?? ""}
              placeholder="Solo servicios"
            />
          </div>
          <div>
            <Label htmlFor="warrantyDays">Garantía (días)</Label>
            <Input
              id="warrantyDays"
              name="warrantyDays"
              type="number"
              min={0}
              defaultValue={item?.warrantyDays ?? ""}
            />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-extrabold text-brand-navy">Visibilidad</h2>
        <div className="mt-4 flex flex-col gap-3">
          <label className="flex items-center gap-3 text-sm font-semibold text-slate-700">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={item?.isActive ?? true}
              className="h-4 w-4 rounded border-slate-300 text-brand-blue"
            />
            Activo en el catálogo público
          </label>
          <label className="flex items-center gap-3 text-sm font-semibold text-slate-700">
            <input
              type="checkbox"
              name="isFeatured"
              defaultChecked={item?.isFeatured ?? false}
              className="h-4 w-4 rounded border-slate-300 text-brand-blue"
            />
            Destacar en la portada
          </label>
        </div>
      </div>

      </fieldset>

      {state.error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          {state.error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {readOnly ? (
          <p className="text-xs font-semibold text-slate-500">
            Solo lectura: no tenés permiso para editar el catálogo.
          </p>
        ) : (
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {item ? "Guardar cambios" : "Crear ítem"}
          </Button>
        )}
        <Link href="/admin/catalogo">
          <Button type="button" variant="ghost" size="lg">
            <ArrowLeft className="h-4 w-4" />
            {readOnly ? "Volver" : "Cancelar"}
          </Button>
        </Link>
      </div>
    </form>
  );
}
