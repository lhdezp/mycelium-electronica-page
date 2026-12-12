"use client";

import { useActionState } from "react";
import { Loader2, Save } from "lucide-react";
import {
  saveAnnouncementAction,
  type AnnouncementFormState,
} from "@/app/admin/anuncios/actions";
import { ImageUploadField } from "@/app/admin/catalogo/image-upload-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type AnnouncementData = {
  id: string;
  title: string;
  details: string | null;
  imageUrl: string;
  publicId: string | null;
  sortOrder: number;
  isActive: boolean;
};

const initialState: AnnouncementFormState = {};

export function AnnouncementForm({ announcement }: { announcement?: AnnouncementData }) {
  const [state, formAction, pending] = useActionState(
    saveAnnouncementAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      {announcement ? <input type="hidden" name="id" value={announcement.id} /> : null}
      <input
        type="hidden"
        name="publicId"
        value={announcement?.publicId ?? ""}
        readOnly
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor={`title-${announcement?.id ?? "new"}`}>Título</Label>
          <Input
            id={`title-${announcement?.id ?? "new"}`}
            name="title"
            defaultValue={announcement?.title ?? ""}
            required
            placeholder="Nuevo ingreso: SSD NVMe"
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor={`details-${announcement?.id ?? "new"}`}>Detalle</Label>
          <Textarea
            id={`details-${announcement?.id ?? "new"}`}
            name="details"
            rows={2}
            defaultValue={announcement?.details ?? ""}
            placeholder="Datos del anuncio que se ven en su página de detalle."
          />
        </div>
        <div>
          <Label htmlFor={`sort-${announcement?.id ?? "new"}`}>Orden</Label>
          <Input
            id={`sort-${announcement?.id ?? "new"}`}
            name="sortOrder"
            type="number"
            defaultValue={announcement?.sortOrder ?? 0}
          />
        </div>
        <label className="flex items-end gap-2 pb-3 text-xs font-semibold text-slate-600">
          <input
            type="checkbox"
            name="isActive"
            defaultChecked={announcement?.isActive ?? true}
            className="h-4 w-4"
          />
          Visible en la página principal
        </label>
      </div>

      <div>
        <Label>Imagen</Label>
        <ImageUploadField defaultValue={announcement?.imageUrl} />
        <p className="mt-1 text-[11px] text-slate-400">
          Se muestra en un marco fijo de 16:7; sube una imagen horizontal (por ejemplo 1600×700).
        </p>
      </div>

      {state.error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-xs font-semibold text-green-700">
          Anuncio guardado.
        </p>
      ) : null}

      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        {announcement ? "Guardar cambios" : "Crear anuncio"}
      </Button>
    </form>
  );
}
