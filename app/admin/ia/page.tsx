import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader, EmptyState } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { AiProviderConfig, AiModel, AiModelCapability, AiProvider } from "@prisma/client";
import { modelOptionsFor } from "@/lib/ai/catalog";
import {
  saveProviderAction,
  toggleProviderAction,
  deleteProviderAction,
  testProviderAction,
  saveModelAction,
  setModelDefaultAction,
  removeModelAction,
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
  models,
}: {
  config: ConfigWithModels;
  capability: AiModelCapability;
  models: AiModel[];
}) {
  const options = modelOptionsFor(config.provider, capability);
  const listId = `models-${config.id}-${capability}`;
  const hasAny = models.length > 0;
  const title = capability === "IMAGE" ? "Modelos de imagen" : "Modelos de texto";

  return (
    <section className="border-t border-slate-100 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{title}</p>
        {!hasAny ? <Badge tone="amber">Sin modelos</Badge> : null}
      </div>

      {hasAny ? (
        <ul className="mt-2 space-y-1.5">
          {models.map((model) => (
            <li key={model.id} className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono text-slate-700">{model.modelId}</span>
              {model.label ? <span className="text-slate-400">{model.label}</span> : null}
              {model.isDefault ? (
                <Badge tone="blue">Por defecto</Badge>
              ) : (
                <form action={setModelDefaultAction}>
                  <input type="hidden" name="configId" value={config.id} />
                  <input type="hidden" name="capability" value={capability} />
                  <input type="hidden" name="modelId" value={model.modelId} />
                  <Button type="submit" size="sm" variant="ghost" className="h-6 px-2 text-[11px]">
                    Hacer default
                  </Button>
                </form>
              )}
              <form action={removeModelAction}>
                <input type="hidden" name="id" value={model.id} />
                <input type="hidden" name="configId" value={config.id} />
                <Button
                  type="submit"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[11px] text-red-600 hover:bg-red-50"
                >
                  Quitar
                </Button>
              </form>
            </li>
          ))}
        </ul>
      ) : null}

      <form action={saveModelAction} className="mt-3 flex flex-wrap items-end gap-2">
        <input type="hidden" name="configId" value={config.id} />
        <input type="hidden" name="capability" value={capability} />
        <datalist id={listId}>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label ?? option.id}
            </option>
          ))}
        </datalist>
        <div className="grow">
          <Label>Modelo</Label>
          <Input name="modelId" list={listId} placeholder={options[0]?.id ?? "escribí el ID del modelo"} />
        </div>
        <label className="flex items-center gap-1.5 pb-2 text-[11px] font-semibold text-slate-600">
          <input type="checkbox" name="isDefault" className="h-4 w-4" />
          Default
        </label>
        <Button type="submit" size="sm">
          Agregar
        </Button>
      </form>
      <p className="mt-1 text-[10px] text-slate-400">
        La lista es un atajo: podés escribir cualquier ID válido de tu cuenta.
      </p>
    </section>
  );
}

function ProviderCard({ config }: { config: ConfigWithModels }) {
  const textModels = config.models.filter((model) => model.capability === "TEXT");
  const imageModels = config.models.filter((model) => model.capability === "IMAGE");

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-extrabold text-brand-navy">
              {config.label} · {config.provider}
            </p>
            {config.isDefault ? <Badge tone="blue">Proveedor por defecto</Badge> : null}
            <Badge tone={statusTone[config.lastStatus] ?? "slate"}>{config.lastStatus}</Badge>
            {!config.apiKeyCipher ? <Badge tone="amber">Sin clave</Badge> : null}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            temp {config.temperature} · {config.maxOutputTokens} tokens ·{" "}
            {config.lastCheckedAt
              ? `probado ${new Intl.DateTimeFormat("es-AR", {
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
            <Button
              type="submit"
              size="sm"
              variant="ghost"
              className="text-red-600 hover:bg-red-50"
            >
              Eliminar
            </Button>
          </form>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ModelSection config={config} capability="TEXT" models={textModels} />
        <ModelSection config={config} capability="IMAGE" models={imageModels} />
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Proveedores de IA"
        description="Configurá OpenAI, OpenRouter o Google AI Studio. Cada proveedor puede tener varios modelos de texto y de imagen; las claves se guardan cifradas con AES-256-GCM y nunca se muestran completas."
      />

      <details className="rounded-2xl border border-slate-200 bg-white">
        <summary className="cursor-pointer px-5 py-4 text-sm font-extrabold text-brand-navy">
          Agregar proveedor
        </summary>
        <form action={saveProviderAction} className="space-y-4 border-t border-slate-100 p-5">
          <ProviderParams config={{ hasKey: false }} />
          <p className="text-[11px] leading-5 text-slate-400">
            Después de crear el proveedor, agregale al menos un modelo de texto y, si vas a
            generar imágenes, un modelo de imagen.
          </p>
          <Button type="submit">Guardar proveedor</Button>
        </form>
      </details>

      {configs.length === 0 ? (
        <EmptyState
          title="Sin proveedores configurados"
          description="Si no configurás ninguno, el asistente público, el agente administrativo y la generación de imágenes quedan deshabilitados."
        />
      ) : (
        <div className="space-y-4">
          {configs.map((config) => (
            <ProviderCard key={config.id} config={config} />
          ))}
        </div>
      )}
    </div>
  );
}
