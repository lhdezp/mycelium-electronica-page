import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/admin/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SocialComposer } from "@/app/admin/redes/social-composer";
import {
  saveTemplateAction,
  deleteTemplateAction,
} from "@/app/admin/redes/actions";

export const dynamic = "force-dynamic";

export default async function SocialPage() {
  const user = await requirePermission("SOCIAL_GENERATE");

  const [items, templates] = await Promise.all([
    db.catalogItem.findMany({
      where: { isActive: true },
      include: { category: true },
      orderBy: [{ isFeatured: "desc" }, { name: "asc" }],
      take: 120,
    }),
    db.socialTemplate.findMany({ orderBy: [{ isDefault: "desc" }, { name: "asc" }] }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Publicaciones para redes"
        description="Generá textos con listas de precios, encabezado, pie y hashtags por categoría. Todo editable antes de publicar."
      />

      <SocialComposer
        items={items.map((item) => ({
          id: item.id,
          name: item.name,
          priceCents: item.priceCents,
          kind: item.kind,
          category: item.category.name,
        }))}
        templates={templates.map((template) => ({
          id: template.id,
          name: template.name,
          header: template.header,
          footer: template.footer,
          hashtags: template.hashtags,
        }))}
      />

      <details className="rounded-2xl border border-slate-200 bg-white">
        <summary className="cursor-pointer px-5 py-4 text-sm font-extrabold text-brand-navy">
          Plantillas de publicación
        </summary>
        <div className="space-y-4 border-t border-slate-100 p-5">
          <form action={saveTemplateAction} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="name">Nombre</Label>
              <Input id="name" name="name" required placeholder="Promo semanal" />
            </div>
            <div>
              <Label htmlFor="hashtags">Hashtags</Label>
              <Input id="hashtags" name="hashtags" placeholder="#MyceliumElectronica" />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="header">Encabezado</Label>
              <Input id="header" name="header" />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="footer">Pie</Label>
              <Textarea id="footer" name="footer" rows={2} />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 sm:col-span-2">
              <input type="checkbox" name="isDefault" className="h-4 w-4" />
              Usar por defecto
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" size="sm">
                Guardar plantilla
              </Button>
            </div>
          </form>

          {templates.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-2">
              {templates.map((template) => (
                <div key={template.id} className="rounded-xl border border-slate-200 p-4">
                  <form action={saveTemplateAction} className="space-y-2">
                    <input type="hidden" name="id" value={template.id} />
                    <Input name="name" defaultValue={template.name} />
                    <Input name="header" defaultValue={template.header ?? ""} placeholder="Encabezado" />
                    <Input name="footer" defaultValue={template.footer ?? ""} placeholder="Pie" />
                    <Input
                      name="hashtags"
                      defaultValue={template.hashtags ?? ""}
                      placeholder="Hashtags"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          name="isDefault"
                          defaultChecked={template.isDefault}
                          className="h-4 w-4"
                        />
                        Predeterminada
                      </label>
                      <div className="flex gap-2">
                        <Button type="submit" size="sm" variant="outline">
                          Guardar
                        </Button>
                        <Button
                          type="submit"
                          size="sm"
                          variant="ghost"
                          formAction={deleteTemplateAction}
                          className="text-red-600 hover:bg-red-50"
                        >
                          Eliminar
                        </Button>
                      </div>
                    </div>
                  </form>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </details>
    </div>
  );
}
