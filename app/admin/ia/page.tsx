import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader, EmptyState } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import type { AiProviderConfig, AiModel, AiModelCatalog, AiModelCapability, AiProvider } from "@prisma/client";
import {
  saveProviderAction,
  toggleProviderAction,
  deleteProviderAction,
  testProviderAction,
  saveModelAction,
  setModelDefaultAction,
  updateProviderModelsAction,
  pinModelAction,
} from "@/app/admin/ia/actions";

export const dynamic = "force-dynamic";

const statusTone: Record<string, "green" | "red" | "amber" | "slate"> = {
  OK: "green",
  INVALID_KEY: "red",
  QUOTA_EXHAUSTED: "amber",
  DISABLED: "slate",
  ERROR: "red",
  UNKNOWN: "slate",
};

type ConfigWithModels = AiProviderConfig & { models: AiModel[] };

function ProviderParams({
  config,
}: {
  config?: {
    id?: string;
    provider?: AiProvider;
    label?: string;
    hasKey?: boolean;
    isEnabled?: boolean;
    isDefault?: boolean;
    temperature?: number;
    maxOutputTokens?: number;
    monthlyBudget?: number;
  };
}) {
  return (
    <>
      {config?.id ? (
        <>
          <input type="hidden" name="id" value={config.id} />
          <input type="hidden" name="provider" value={config.provider} />
        </>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {config?.id ? null : (
          <div>
            <Label>Proveedor</Label>
            <Select name="provider" defaultValue="OPENAI">
              <option value="OPENAI">OpenAI</option>
              <option value="OPENROUTER">OpenRouter</option>
              <option value="GOOGLE">Google AI Studio</option>
            </Select>
          </div>
        )}
        <div>
          <Label>Etiqueta</Label>
          <Input name="label" defaultValue={config?.label ?? "Principal"} />
        </div>
        <div className="sm:col-span-2">
          <Label>API key {config?.hasKey ? "(ya configurada)" : ""}</Label>
          <Input
            name="apiKey"
            type="password"
            placeholder={config?.hasKey ? "Dejar vacío para conservar" : "sk-..."}
            autoComplete="off"
          />
        </div>
        <div>
          <Label>Temperatura</Label>
          <Input
            name="temperature"
            type="number"
            step="0.1"
            min={0}
            max={2}
            defaultValue={config?.temperature ?? 0.4}
          />
        </div>
        <div>
          <Label>Máx. tokens de salida</Label>
          <Input
            name="maxOutputTokens"
            type="number"
            min={100}
            max={8000}
            defaultValue={config?.maxOutputTokens ?? 1200}
          />
        </div>
        <div>
          <Label>Presupuesto mensual (pesos)</Label>
          <Input
            name="monthlyBudget"
            type="number"
            min={0}
            step="0.01"
            defaultValue={Number(config?.monthlyBudget ?? 0).toFixed(2)}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <input type="checkbox" name="isEnabled" defaultChecked={config?.isEnabled ?? true} className="h-4 w-4" />
          Habilitado
        </label>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <input type="checkbox" name="isDefault" defaultChecked={config?.isDefault ?? false} className="h-4 w-4" />
          Proveedor por defecto
        </label>
      </div>
    </>
  );
}

function ModelSection({
  config,
  capability,
  catalog,
  models,
}: {
  config: ConfigWithModels;
  capability: AiModelCapability;
  catalog: AiModelCatalog[];
  models: AiModel[];
}) {
  const pinned = new Set(models.map((model) => model.modelId));
  const defaultModel = models.find((model) => model.isDefault);
  const title = capability === "IMAGE" ? "Modelos de imagen" : "Modelos de texto";
  let latest: Date | null = null;
  for (const entry of catalog) {
    if (!latest || entry.fetchedAt > latest) latest = entry.fetchedAt;
  }
  const fetchedAt = latest ? latest.toISOString() : null;

  return (
    <section className="border-t border-slate-100 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{title}</p>
        <div className="flex items-center gap-2">
          {fetchedAt ? (
            <span className="text-[10px] text-slate-400">
              listado {new Intl.DateTimeFormat("es-419", { dateStyle: "short" }).format(new Date(fetchedAt))}
            </span>
          ) : null}
          <form action={updateProviderModelsAction}>
            <input type="hidden" name="configId" value={config.id} />
            <Button type="submit" size="sm" variant="outline" className="h-7 px-2 text-[11px]">
              Actualizar listado
            </Button>
          </form>
        </div>
      </div>

      {catalog.length > 0 ? (
        <ul className="mt-2 max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {catalog.map((entry) => {
            const isPinned = pinned.has(entry.modelId);
            const isDefault = defaultModel?.modelId === entry.modelId;
            return (
              <li key={entry.modelId} className="flex flex-wrap items-center gap-2 text-xs">
                <span className="break-all font-mono text-slate-700">{entry.modelId}</span>
                {entry.label ? <span className="text-slate-400">{entry.label}</span> : null}
                {isDefault ? <Badge tone="blue">Por defecto</Badge> : null}

                {isPinned ? (
                  <>
                    {!isDefault ? (
                      <form action={setModelDefaultAction}>
                        <input type="hidden" name="configId" value={config.id} />
                        <input type="hidden" name="capability" value={capability} />
                        <input type="hidden" name="modelId" value={entry.modelId} />
                        <Button type="submit" size="sm" variant="ghost" className="h-6 px-2 text-[11px]">
                          Hacer default
                        </Button>
                      </form>
                    ) : null}
                    <form action={pinModelAction}>
                      <input type="hidden" name="configId" value={config.id} />
                      <input type="hidden" name="capability" value={capability} />
                      <input type="hidden" name="modelId" value={entry.modelId} />
                      <input type="hidden" name="enabled" value="off" />
                      <ConfirmSubmit
                        confirmMessage={`¿Quitar el modelo ${entry.modelId} de esta sección?`}
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-[11px] text-red-600 hover:bg-red-50"
                      >
                        Quitar
                      </ConfirmSubmit>
                    </form>
                  </>
                ) : (
                  <form action={pinModelAction}>
                    <input type="hidden" name="configId" value={config.id} />
                    <input type="hidden" name="capability" value={capability} />
                    <input type="hidden" name="modelId" value={entry.modelId} />
                    <input type="hidden" name="enabled" value="on" />
                    <Button type="submit" size="sm" variant="ghost" className="h-6 px-2 text-[11px]">
                      Habilitar
                    </Button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-[11px] text-slate-400">
          {config.apiKeyCipher
            ? "Sin listado. Haz clic en “Actualizar listado” para cargar los modelos disponibles del proveedor."
            : "Sin clave configurada: cárgala para listar los modelos del proveedor."}
        </p>
      )}

      <details className="mt-3">
        <summary className="cursor-pointer text-[11px] font-bold text-brand-blue">Agregar un modelo a mano</summary>
        <form action={saveModelAction} className="mt-2 flex flex-wrap items-end gap-2">
          <input type="hidden" name="configId" value={config.id} />
          <input type="hidden" name="capability" value={capability} />
          <div className="grow">
            <Label>Modelo</Label>
            <Input name="modelId" placeholder="escribe el ID del modelo" />
          </div>
          <label className="flex items-center gap-1.5 pb-2 text-[11px] font-semibold text-slate-600">
            <input type="checkbox" name="isDefault" className="h-4 w-4" />
            Predeterminado
          </label>
          <Button type="submit" size="sm">
            Agregar
          </Button>
        </form>
      </details>
    </section>
  );
}

function ProviderCard({ config, catalog }: { config: ConfigWithModels; catalog: AiModelCatalog[] }) {
  const textModels = config.models.filter((model) => model.capability === "TEXT");
  const imageModels = config.models.filter((model) => model.capability === "IMAGE");
  const textCatalog = catalog.filter((entry) => entry.provider === config.provider && entry.capability === "TEXT");
  const imageCatalog = catalog.filter((entry) => entry.provider === config.provider && entry.capability === "IMAGE");

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="break-words text-sm font-extrabold text-brand-navy">
              {config.label} · {config.provider}
            </p>
            {config.isDefault ? <Badge tone="blue">Proveedor por defecto</Badge> : null}
            <Badge tone={statusTone[config.lastStatus] ?? "slate"}>{config.lastStatus}</Badge>
            {!config.apiKeyCipher ? <Badge tone="amber">Sin clave</Badge> : null}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            temp {config.temperature} · {config.maxOutputTokens} tokens ·{" "}
            {config.lastCheckedAt
              ? `probado ${new Intl.DateTimeFormat("es-419", {
                  dateStyle: "short",
                  timeStyle: "short",
                }).format(config.lastCheckedAt)}`
              : "nunca probado"}
          </p>
          {config.lastError ? (
            <p className="mt-1 max-w-2xl truncate text-[11px] text-red-500">{config.lastError}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {textModels.length > 0 ? (
            <form action={testProviderAction}>
              <input type="hidden" name="id" value={config.id} />
              <Button type="submit" size="sm" variant="outline">
                Probar
              </Button>
            </form>
          ) : null}
          <form action={toggleProviderAction}>
            <input type="hidden" name="id" value={config.id} />
            <Button type="submit" size="sm" variant="ghost">
              {config.isEnabled ? "Deshabilitar" : "Habilitar"}
            </Button>
          </form>
          <form action={deleteProviderAction}>
            <input type="hidden" name="id" value={config.id} />
            <ConfirmSubmit
              confirmMessage={`¿Eliminar el proveedor "${config.label}"? Se borrarán sus modelos configurados.`}
              size="sm"
              variant="ghost"
              className="text-red-600 hover:bg-red-50"
            >
              Eliminar
            </ConfirmSubmit>
          </form>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ModelSection config={config} capability="TEXT" catalog={textCatalog} models={textModels} />
        <ModelSection config={config} capability="IMAGE" catalog={imageCatalog} models={imageModels} />
      </div>

      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-bold text-brand-blue">Editar proveedor</summary>
        <form action={saveProviderAction} className="mt-3 space-y-4 border-t border-slate-100 pt-3">
          <ProviderParams
            config={{
              id: config.id,
              provider: config.provider,
              label: config.label,
              hasKey: Boolean(config.apiKeyCipher),
              isEnabled: config.isEnabled,
              isDefault: config.isDefault,
              temperature: config.temperature,
              maxOutputTokens: config.maxOutputTokens,
              monthlyBudget: Number(config.monthlyBudget),
            }}
          />
          <Button type="submit" size="sm">
            Guardar cambios
          </Button>
        </form>
      </details>
    </div>
  );
}

export default async function AiConfigPage() {
  await requirePermission("AI_CONFIG_MANAGE");

  const configs = await db.aiProviderConfig.findMany({
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    include: { models: true },
  });
  const catalog = await db.aiModelCatalog.findMany();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Proveedores de IA"
        description="Configura OpenAI, OpenRouter o Google AI Studio. Cada proveedor puede tener varios modelos de texto y de imagen; las claves se guardan cifradas con AES-256-GCM y nunca se muestran completas."
      />

      <details className="rounded-2xl border border-slate-200 bg-white">
        <summary className="cursor-pointer px-5 py-4 text-sm font-extrabold text-brand-navy">
          Agregar proveedor
        </summary>
        <form action={saveProviderAction} className="space-y-4 border-t border-slate-100 p-5">
          <ProviderParams config={{ hasKey: false }} />
          <p className="text-[11px] leading-5 text-slate-400">
            Al guardar, si el proveedor trae clave, se listan automáticamente sus modelos disponibles.
            Después habilita los que vas a usar para agentes (texto) y para generación de imágenes.
          </p>
          <Button type="submit">Guardar proveedor</Button>
        </form>
      </details>

      {configs.length === 0 ? (
        <EmptyState
          title="Sin proveedores configurados"
          description="Si no configuras ninguno, el asistente público, el agente administrativo y la generación de imágenes quedan deshabilitados."
        />
      ) : (
        <div className="space-y-4">
          {configs.map((config) => (
            <ProviderCard key={config.id} config={config} catalog={catalog} />
          ))}
        </div>
      )}
    </div>
  );
}
