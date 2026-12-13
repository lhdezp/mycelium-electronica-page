"use client";

import Image from "next/image";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, FileArchive, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { generateSocialAction, type SocialState } from "@/app/admin/redes/actions";
import { formatSocialPost } from "@/lib/social-format";
import { formatPriceFromCup } from "@/lib/money";
import { createZip, downloadBlob, type ZipFile } from "@/lib/zip";
import {
  SOCIAL_NETWORKS,
  type SocialNetwork,
  type SocialPreset,
} from "@/lib/social-presets";
import { slugify } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type SocialItem = {
  id: string;
  name: string;
  price: number;
  kind: "PRODUCT" | "SERVICE";
  category: string;
  imageUrl: string | null;
};

const initialState: SocialState = {};

function imageExtension(contentType: string) {
  if (contentType.includes("png")) return "png";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("gif")) return "gif";
  return "jpg";
}

export function SocialComposer({
  items,
  presets,
  defaultHeader,
  defaultFooter,
  defaultHashtags,
  currency,
  cupPerUsd,
  showUsd,
  brandHashtag,
  downloadBase,
}: {
  items: SocialItem[];
  presets: SocialPreset[];
  defaultHeader: string;
  defaultFooter: string;
  defaultHashtags: string;
  currency: string;
  cupPerUsd: number;
  showUsd: boolean;
  brandHashtag: string;
  downloadBase: string;
}) {
  const [state, formAction, pending] = useActionState(generateSocialAction, initialState);
  const [network, setNetwork] = useState<SocialNetwork>("FACEBOOK");
  const [presetId, setPresetId] = useState("custom");
  const [header, setHeader] = useState(defaultHeader);
  const [footer, setFooter] = useState(defaultFooter);
  const [hashtags, setHashtags] = useState(defaultHashtags);
  const [selected, setSelected] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [zipping, setZipping] = useState(false);

  const selectedItems = useMemo(
    () => items.filter((item) => selected.includes(item.id)),
    [items, selected],
  );

  const preview = useMemo(
    () =>
      formatSocialPost({
        items: selectedItems,
        network,
        header,
        footer,
        extraHashtags: hashtags.split(/\s+/).filter(Boolean),
        brandHashtag,
        currency,
        cupPerUsd,
        showUsd,
      }),
    [selectedItems, network, header, footer, hashtags, brandHashtag, currency, cupPerUsd, showUsd],
  );

  const text = state.text ?? preview;
  const lastAnnounced = useRef<SocialState | undefined>(undefined);

  useEffect(() => {
    if (!state || state === lastAnnounced.current) return;
    lastAnnounced.current = state;
    if (state.text) {
      toast.success("Publicación generada.");
    }
  }, [state]);

  function applyPreset(id: string) {
    setPresetId(id);
    const preset = presets.find((entry) => entry.id === id);
    if (!preset) return;
    setHeader(preset.header);
    setFooter(preset.footer);
    setHashtags(preset.hashtags);
  }

  function toggleItem(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );
  }

  async function copy() {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function downloadZip() {
    if (zipping) return;
    setZipping(true);
    try {
      const files: ZipFile[] = [
        { name: "publicacion.txt", data: new TextEncoder().encode(text) },
      ];

      for (const item of selectedItems) {
        if (!item.imageUrl) continue;
        try {
          const response = await fetch(item.imageUrl);
          if (!response.ok) continue;
          const bytes = new Uint8Array(await response.arrayBuffer());
          const extension = imageExtension(response.headers.get("content-type") ?? "");
          files.push({ name: `${slugify(item.name) || item.id}.${extension}`, data: bytes });
        } catch {
          // A single blocked image should not cancel the whole download.
        }
      }

      downloadBlob(createZip(files), `${downloadBase}-${network.toLowerCase()}.zip`);
    } finally {
      setZipping(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
      <form action={formAction} className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="network">Red social</Label>
            <Select
              id="network"
              name="network"
              value={network}
              onChange={(event) => setNetwork(event.target.value as SocialNetwork)}
            >
              {SOCIAL_NETWORKS.map((entry) => (
                <option key={entry.value} value={entry.value}>
                  {entry.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="preset">Preset</Label>
            <Select
              id="preset"
              value={presetId}
              onChange={(event) => applyPreset(event.target.value)}
            >
              <option value="custom">Personalizado</option>
              {presets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <Label>Ítems a incluir</Label>
            <button
              type="button"
              onClick={() => setSelected(selected.length === items.length ? [] : items.map((i) => i.id))}
              className="text-[11px] font-bold text-brand-blue hover:underline"
            >
              {selected.length === items.length ? "Quitar todos" : "Seleccionar todos"}
            </button>
          </div>
          <div className="grid max-h-64 grid-cols-1 gap-1 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
            {items.map((item) => {
              const checked = selected.includes(item.id);
              return (
                <label
                  key={item.id}
                  className={`flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-xs ${
                    checked ? "bg-brand-mist text-brand-navy" : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="checkbox"
                    name="itemIds"
                    value={item.id}
                    checked={checked}
                    onChange={() => toggleItem(item.id)}
                    className="h-3.5 w-3.5"
                  />
                  {item.imageUrl ? (
                    <Image
                      src={item.imageUrl}
                      alt=""
                      width={24}
                      height={24}
                      className="h-6 w-6 rounded object-cover"
                    />
                  ) : null}
                  <span className="min-w-0 flex-1 truncate">
                    {item.name}
                    <span className="ml-1 text-[10px] text-slate-400">
                      {formatPriceFromCup(item.price, currency, cupPerUsd)}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div>
          <Label htmlFor="header">Encabezado</Label>
          <Input
            id="header"
            name="header"
            value={header}
            onChange={(event) => {
              setPresetId("custom");
              setHeader(event.target.value);
            }}
            placeholder={defaultHeader}
          />
        </div>
        <div>
          <Label htmlFor="footer">Pie</Label>
          <Textarea
            id="footer"
            name="footer"
            value={footer}
            onChange={(event) => {
              setPresetId("custom");
              setFooter(event.target.value);
            }}
            rows={2}
            placeholder="Consulta por WhatsApp y coordinamos."
          />
        </div>
        <div>
          <Label htmlFor="hashtags">Hashtags extra</Label>
          <Input
            id="hashtags"
            name="hashtags"
            value={hashtags}
            onChange={(event) => {
              setPresetId("custom");
              setHashtags(event.target.value);
            }}
            placeholder="#Oferta #ServicioTecnico"
          />
          <p className="mt-1 text-[11px] text-slate-400">
            Los hashtags de las categorías se agregan automáticamente.
          </p>
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-xs text-slate-600">
          <input type="checkbox" name="aiPolish" className="mt-0.5 h-4 w-4" />
          <span>
            <span className="block font-bold text-brand-navy">Pulir con IA</span>
            Mantiene precios y datos; mejora el tono. Si no hay proveedor, se usa la versión base.
          </span>
        </label>

        {state.error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {state.error}
          </p>
        ) : null}

        <Button type="submit" disabled={pending || selected.length === 0}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
          Generar publicación
        </Button>
      </form>

      <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-24">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-brand-navy">Publicación</h2>
          <div className="flex shrink-0 flex-wrap justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={downloadZip}
              disabled={zipping}
            >
              {zipping ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileArchive className="h-3.5 w-3.5" />
              )}
              ZIP de imágenes
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={copy} disabled={!text}>
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copiado" : "Copiar"}
            </Button>
          </div>
        </div>
        <Textarea
          readOnly
          rows={18}
          value={text}
          className="mt-3 font-mono text-xs leading-6"
        />
        <p className="mt-2 text-[11px] text-slate-400">
          {network === "WHATSAPP"
            ? "Formato WhatsApp: *negrita* y saltos de línea."
            : network === "TELEGRAM"
              ? "Formato Telegram: *negrita* y saltos de línea."
              : "Formato Facebook: texto plano con saltos de línea."}
        </p>
      </div>
    </div>
  );
}
