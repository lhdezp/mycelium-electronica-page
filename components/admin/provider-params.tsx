"use client";

import { useState } from "react";
import type { AiProvider } from "@prisma/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

type ProviderParamsValue = {
  id?: string;
  provider?: AiProvider;
  label?: string;
  baseUrl?: string | null;
  hasKey?: boolean;
  isEnabled?: boolean;
  isDefault?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  monthlyBudget?: number;
};

export function ProviderParams({ config }: { config?: ProviderParamsValue }) {
  // El select solo existe al crear: al editar el proveedor queda fijo.
  const [provider, setProvider] = useState<AiProvider>(config?.provider ?? "OPENAI");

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
            <Select
              name="provider"
              value={provider}
              onChange={(event) => setProvider(event.target.value as AiProvider)}
            >
              <option value="OPENAI">OpenAI o compatible</option>
              <option value="OPENROUTER">OpenRouter</option>
              <option value="GOOGLE">Google AI Studio</option>
              <option value="AGNES">Agnes AI</option>
            </Select>
          </div>
        )}
        <div>
          <Label>Etiqueta</Label>
          <Input name="label" defaultValue={config?.label ?? "Principal"} />
        </div>
        {provider === "OPENAI" ? (
          <div className="sm:col-span-2 lg:col-span-3">
            <Label>URL base (opcional)</Label>
            <Input
              name="baseUrl"
              inputMode="url"
              placeholder="https://api.openai.com/v1"
              defaultValue={config?.baseUrl ?? ""}
              autoComplete="off"
            />
            <p className="mt-1 text-[11px] leading-5 text-slate-400">
              Vacía para usar OpenAI oficial. Para un proveedor compatible (Groq, DeepSeek, Ollama, un
              proxy propio, etc.) poné su raíz de API, por ejemplo{" "}
              <span className="font-mono">https://api.groq.com/openai/v1</span>.
            </p>
          </div>
        ) : null}
        <div className="sm:col-span-2 lg:col-span-3">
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
