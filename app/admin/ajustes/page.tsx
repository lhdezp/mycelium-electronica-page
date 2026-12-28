import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/admin/shared";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateSettingsAction } from "@/app/admin/ajustes/actions";
import { LogoUploadField } from "@/app/admin/ajustes/logo-upload-field";
import { DEFAULT_BRANDING, normalizeHexColor } from "@/lib/branding";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requirePermission("SETTINGS_MANAGE");

  const settings = await db.businessSettings.findUnique({ where: { id: "singleton" } });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Ajustes del negocio"
        description="Estos datos alimentan la página principal, el pie de página, los mensajes de WhatsApp y el asistente de IA."
      />

      <ActionForm
        action={updateSettingsAction}
        successMessage="Ajustes guardados."
        className="space-y-5"
      >
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-extrabold text-brand-navy">Identidad</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="businessName">Nombre del negocio</Label>
              <Input
                id="businessName"
                name="businessName"
                defaultValue={settings?.businessName ?? "Mycelium Electrónica"}
                required
              />
            </div>
            <div>
              <Label htmlFor="tagline">Tagline</Label>
              <Input
                id="tagline"
                name="tagline"
                defaultValue={settings?.tagline ?? "Tecnología que resuelve."}
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="heroTitle">Título de la página principal</Label>
              <Input id="heroTitle" name="heroTitle" defaultValue={settings?.heroTitle ?? ""} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="heroSubtitle">Subtítulo de la página principal</Label>
              <Textarea
                id="heroSubtitle"
                name="heroSubtitle"
                rows={2}
                defaultValue={settings?.heroSubtitle ?? ""}
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="about">Sobre el negocio</Label>
              <Textarea id="about" name="about" rows={4} defaultValue={settings?.about ?? ""} />
            </div>
            <div>
              <Label htmlFor="shortName">Nombre corto</Label>
              <Input
                id="shortName"
                name="shortName"
                defaultValue={settings?.shortName ?? ""}
                placeholder="Se deriva del nombre si lo dejás vacío"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Lo usan el icono de la app y el panel de administración.
              </p>
            </div>
            <div>
              <Label htmlFor="businessDescription">De qué se ocupa el negocio</Label>
              <Input
                id="businessDescription"
                name="businessDescription"
                defaultValue={settings?.businessDescription ?? ""}
                placeholder="Ej: venta de productos y atención al cliente"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Una línea. La usan los asistentes de IA para hablar del negocio.
              </p>
            </div>
            <div>
              <Label htmlFor="defaultHashtag">Hashtag principal</Label>
              <Input
                id="defaultHashtag"
                name="defaultHashtag"
                defaultValue={settings?.defaultHashtag ?? ""}
                placeholder="Se deriva del nombre si lo dejás vacío"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Se agrega a las publicaciones de redes. Sin el signo “#”.
              </p>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="heroBulletins">Puntos destacados</Label>
              <Textarea
                id="heroBulletins"
                name="heroBulletins"
                rows={4}
                defaultValue={settings?.heroBulletins ?? ""}
                placeholder={"Línea por punto, hasta 4"}
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Se muestran en la portada. Vacío = el bloque no aparece.
              </p>
            </div>
          </div>
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
              Colores de marca
            </h3>
            <p className="mt-1 text-[11px] text-slate-400">
              Los usa la app móvil para el tema, la pantalla de carga y el descubrimiento del negocio.
            </p>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="brandPrimary">Color primario</Label>
                <input
                  id="brandPrimary"
                  name="brandPrimary"
                  type="color"
                  defaultValue={normalizeHexColor(settings?.brandPrimary, DEFAULT_BRANDING.primary)}
                  className="mt-1 h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-white p-1"
                />
              </div>
              <div>
                <Label htmlFor="brandAccent">Color de acento</Label>
                <input
                  id="brandAccent"
                  name="brandAccent"
                  type="color"
                  defaultValue={normalizeHexColor(settings?.brandAccent, DEFAULT_BRANDING.accent)}
                  className="mt-1 h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-white p-1"
                />
              </div>
              <div>
                <Label htmlFor="brandNavy">Color oscuro</Label>
                <input
                  id="brandNavy"
                  name="brandNavy"
                  type="color"
                  defaultValue={normalizeHexColor(settings?.brandNavy, DEFAULT_BRANDING.navy)}
                  className="mt-1 h-11 w-full cursor-pointer rounded-xl border border-slate-200 bg-white p-1"
                />
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-extrabold text-brand-navy">Logo</h2>
          <p className="mt-1 text-xs text-slate-500">
            Dos archivos con usos distintos. El SVG manda en la web; el PNG cubre los
            lugares donde el SVG no funciona (favicon, iconos de la app y vistas previas al
            compartir).
          </p>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <div>
              <Label>Logo de la web (SVG)</Label>
              <LogoUploadField
                key={settings?.logoUrl ?? "logo-empty"}
                urlName="logoUrl"
                fileName="logoFile"
                defaultValue={settings?.logoUrl}
                accept=".svg,image/svg+xml,image/png,image/webp"
                allowedTypes={["image/svg+xml", "image/png", "image/webp"]}
              />
              <p className="mt-2 text-[11px] text-slate-400">
                Header, portada, login y panel. Si no hay SVG, se usa el PNG.
              </p>
            </div>
            <div>
              <Label>Logo para iconos y redes (PNG)</Label>
              <LogoUploadField
                key={settings?.logoPngUrl ?? "logo-png-empty"}
                urlName="logoPngUrl"
                fileName="logoPngFile"
                defaultValue={settings?.logoPngUrl}
                accept="image/png,image/webp"
                allowedTypes={["image/png", "image/webp"]}
              />
              <p className="mt-2 text-[11px] text-slate-400">
                Favicon, Apple touch, iconos PWA y Open Graph. Sin este archivo se mantienen
                los iconos actuales.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-extrabold text-brand-navy">Contacto</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="whatsapp">WhatsApp (con código país)</Label>
              <Input
                id="whatsapp"
                name="whatsapp"
                defaultValue={settings?.whatsapp ?? ""}
                placeholder="5491123456789"
              />
            </div>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                defaultValue={settings?.email ?? ""}
              />
            </div>
            <div>
              <Label htmlFor="facebookUrl">Facebook</Label>
              <Input
                id="facebookUrl"
                name="facebookUrl"
                type="url"
                defaultValue={settings?.facebookUrl ?? ""}
              />
            </div>
            <div>
              <Label htmlFor="instagramUrl">Instagram</Label>
              <Input
                id="instagramUrl"
                name="instagramUrl"
                type="url"
                defaultValue={settings?.instagramUrl ?? ""}
              />
            </div>
            <div>
              <Label htmlFor="phone">Teléfono</Label>
              <Input id="phone" name="phone" defaultValue={settings?.phone ?? ""} />
            </div>
            <div>
              <Label htmlFor="hours">Horarios</Label>
              <Input id="hours" name="hours" defaultValue={settings?.hours ?? ""} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="address">Dirección</Label>
              <Input id="address" name="address" defaultValue={settings?.address ?? ""} />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-extrabold text-brand-navy">Operación</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="currency">Moneda principal</Label>
              <select
                id="currency"
                name="currency"
                defaultValue={settings?.currency ?? "CUP"}
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              >
                <option value="CUP">CUP (peso cubano)</option>
                <option value="USD">USD (dólar)</option>
              </select>
              <p className="mt-1 text-[11px] text-slate-400">
                Los precios se guardan en CUP; esta opción define cómo se muestran.
              </p>
            </div>
            <div>
              <Label htmlFor="exchangeRateCupPerUsd">Equivalencia (CUP por 1 USD)</Label>
              <Input
                id="exchangeRateCupPerUsd"
                name="exchangeRateCupPerUsd"
                type="number"
                min={1}
                step={1}
                defaultValue={settings?.exchangeRateCupPerUsd ?? 1}
                required
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Se usa para convertir precios cargados en USD y para mostrar el equivalente.
              </p>
            </div>
            <div>
              <Label htmlFor="timezone">Zona horaria</Label>
              <Input
                id="timezone"
                name="timezone"
                defaultValue={settings?.timezone ?? "America/Argentina/Buenos_Aires"}
              />
            </div>
          </div>
          <label className="mt-4 flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-xs text-slate-600">
            <input
              type="checkbox"
              name="showUsdPrices"
              defaultChecked={settings?.showUsdPrices ?? true}
              className="mt-0.5 h-4 w-4"
            />
            <span>
              <span className="block font-bold text-brand-navy">Mostrar equivalente en USD</span>
              Agrega el precio aproximado en dólares junto al precio principal.
            </span>
          </label>
          <label className="mt-3 flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-xs text-slate-600">
            <input
              type="checkbox"
              name="aiEnabled"
              defaultChecked={settings?.aiEnabled ?? false}
              className="mt-0.5 h-4 w-4"
            />
            <span>
              <span className="block font-bold text-brand-navy">Asistente de IA público</span>
              Si está desactivado, el widget muestra “Servicio no disponible” y deriva a WhatsApp.
            </span>
          </label>
        </section>

        <SubmitButton size="lg" pendingLabel="Guardando…">
          Guardar ajustes
        </SubmitButton>
      </ActionForm>
    </div>
  );
}
