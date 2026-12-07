import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader, EmptyState } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  saveProviderAction,
  toggleProviderAction,
  deleteProviderAction,
  testProviderAction,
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

function ProviderFields({
  config,
}: {
  config?: {
    id: string;
    provider: string;
    label: string;
    model: string;
    hasKey: boolean;
    isEnabled: boolean;
    isDefault: boolean;
    temperature: number;
    maxOutputTokens: number;
    monthlyBudget: number;
  };
}) {
  return (
    <>
      {config ? <input type="hidden" name="id" value={config.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <Label>Proveedor</Label>
          <Select name="provider" defaultValue={config?.provider ?? "OPENAI"}>
            <option value="OPENAI">OpenAI</option>
            <option value="OPENROUTER">OpenRouter</option>
            <option value="GOOGLE">Google AI Studio</option>
          </Select>
        </div>
        <div>
          <Label>Etiqueta</Label>
          <Input name="label" defaultValue={config?.label ?? "Principal"} />
        </div>
        <div>
          <Label>Modelo</Label>
          <Input
            name="model"
            defaultValue={config?.model ?? "gpt-4.1-mini"}
            placeholder="gpt-4.1-mini"
          />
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
          <input
            type="checkbox"
            name="isEnabled"
            defaultChecked={config?.isEnabled ?? true}
            className="h-4 w-4"
          />
          Habilitado
        </label>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <input
            type="checkbox"
            name="isDefault"
            defaultChecked={config?.isDefault ?? false}
            className="h-4 w-4"
          />
          Usar por defecto
        </label>
      </div>
    </>
  );
}

export default async function AiConfigPage() {
  await requirePermission("AI_CONFIG_MANAGE");

  const configs = await db.aiProviderConfig.findMany({ orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Proveedores de IA"
        description="Configurá OpenAI, OpenRouter o Google AI Studio. Las claves se guardan cifradas con AES-256-GCM y nunca se muestran completas."
      />

      <details className="rounded-2xl border border-slate-200 bg-white">
        <summary className="cursor-pointer px-5 py-4 text-sm font-extrabold text-brand-navy">
          Agregar proveedor
        </summary>
        <form action={saveProviderAction} className="space-y-4 border-t border-slate-100 p-5">
          <ProviderFields />
          <Button type="submit">Guardar proveedor</Button>
        </form>
      </details>

      {configs.length === 0 ? (
        <EmptyState
          title="Sin proveedores configurados"
          description="Si no configurás ninguno, el asistente público y el agente administrativo quedan deshabilitados."
        />
      ) : (
        <div className="space-y-4">
          {configs.map((config) => (
            <div key={config.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-extrabold text-brand-navy">
                      {config.label} · {config.provider}
                    </p>
                    {config.isDefault ? <Badge tone="blue">Por defecto</Badge> : null}
                    <Badge tone={statusTone[config.lastStatus] ?? "slate"}>
                      {config.lastStatus}
                    </Badge>
                    {!config.apiKeyCipher ? <Badge tone="amber">Sin clave</Badge> : null}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Modelo {config.model} · temp {config.temperature} · {config.maxOutputTokens} tokens
                    {config.lastCheckedAt
                      ? ` · probado ${new Intl.DateTimeFormat("es-AR", {
                          dateStyle: "short",
                          timeStyle: "short",
                        }).format(config.lastCheckedAt)}`
                      : ""}
                  </p>
                  {config.lastError ? (
                    <p className="mt-1 max-w-2xl truncate text-[11px] text-red-500">
                      {config.lastError}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <form action={testProviderAction}>
                    <input type="hidden" name="id" value={config.id} />
                    <Button type="submit" size="sm" variant="outline">
                      Probar
                    </Button>
                  </form>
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

              <details className="mt-3">
                <summary className="cursor-pointer text-xs font-bold text-brand-blue">
                  Editar configuración
                </summary>
                <form action={saveProviderAction} className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                  <ProviderFields
                    config={{
                      id: config.id,
                      provider: config.provider,
                      label: config.label,
                      model: config.model,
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
          ))}
        </div>
      )}
    </div>
  );
}
