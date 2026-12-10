"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ExternalLink,
  ImageIcon,
  ImagePlus,
  Sparkles,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChatBubble, ChatComposer, ChatEmptyState, ChatPanel, ChatThread } from "@/components/chat/chat-ui";
import { deleteGeneratedAssetAction } from "@/app/admin/imagenes/actions";
import type { ImageChatMessage, ImageTurnResponse } from "@/lib/chat-types";
import { localMessageMeta } from "@/lib/chat-local";

export type ImageProviderOption = {
  configId: string;
  label: string;
  provider: string;
  modelIds: string[];
  defaultModelId?: string;
};

const presets = [
  "Fondo azul profundo con grid de circuito sutil, producto centrado, iluminación de estudio, estilo publicitario premium",
  "Escena de taller tecnológico limpio, laptop abierta, herramientas ordenadas, luz cálida, composición minimalista",
  "Composición geométrica con los colores de la marca, tipografía grande para oferta, estética moderna",
];

export function ImageChat({
  threadId: initialThreadId,
  initialMessages,
  imageProviders,
}: {
  threadId: string | null;
  initialMessages: ImageChatMessage[];
  imageProviders: ImageProviderOption[];
}) {
  const router = useRouter();
  const [threadId, setThreadId] = useState(initialThreadId);
  const [messages, setMessages] = useState<ImageChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);
  const [providerId, setProviderId] = useState(imageProviders[0]?.configId ?? "");
  const [modelId, setModelId] = useState(imageProviders[0]?.defaultModelId ?? "");
  const [reference, setReference] = useState<File | null>(null);
  const [referenceKey, setReferenceKey] = useState(0);
  const [usePrevious, setUsePrevious] = useState(true);
  const [referencePreview, setReferencePreview] = useState<string | null>(null);

  useEffect(() => {
    if (!reference) {
      setReferencePreview(null);
      return;
    }
    const url = URL.createObjectURL(reference);
    setReferencePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [reference, referenceKey]);

  const selectedProvider = useMemo(
    () => imageProviders.find((provider) => provider.configId === providerId) ?? imageProviders[0],
    [imageProviders, providerId],
  );

  const currentModel = selectedProvider?.modelIds.includes(modelId)
    ? modelId
    : selectedProvider?.defaultModelId ?? selectedProvider?.modelIds[0] ?? "";

  const hasPreviousImage = messages.some(
    (message) => message.role === "ASSISTANT" && Boolean(message.asset?.url),
  );

  function handleProviderChange(value: string) {
    setProviderId(value);
    const next = imageProviders.find((provider) => provider.configId === value);
    setModelId(next?.defaultModelId ?? next?.modelIds[0] ?? "");
  }

  async function send(raw?: string) {
    const instruction = (raw ?? input).trim();
    if (!instruction || pending || imageProviders.length === 0) return;

    setInput("");
    setPending(true);

    const objectUrl = reference ? URL.createObjectURL(reference) : null;
    const localUserMessage: ImageChatMessage = {
      ...localMessageMeta("local"),
      role: "USER",
      content: instruction,
      asset: null,
      attachment: objectUrl ? { url: objectUrl, name: reference?.name } : null,
    };
    setMessages((current) => [...current, localUserMessage]);

    try {
      const body = new FormData();
      body.set("instruction", instruction);
      if (threadId) body.set("threadId", threadId);
      if (selectedProvider) body.set("providerId", selectedProvider.configId);
      if (currentModel) body.set("imageModel", currentModel);
      if (reference) body.set("reference", reference);
      body.set("usePrevious", usePrevious ? "1" : "0");

      const response = await fetch("/api/admin/images/generate", {
        method: "POST",
        body,
      });
      const data = (await response.json().catch(() => ({}))) as Partial<ImageTurnResponse> & {
        error?: string;
      };

      if (!response.ok || !data.message || !data.thread) {
        throw new Error(data.error ?? "No pudimos generar la imagen.");
      }

      setMessages((current) => [
        ...current.map((message) =>
          message.id === localUserMessage.id ? (data.userMessage ?? message) : message,
        ),
        data.message as ImageChatMessage,
      ]);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setPending(false);
      setReference(null);
      setReferenceKey((value) => value + 1);

      if (!threadId) {
        setThreadId(data.thread.id);
        router.replace(`/admin/imagenes?hilo=${data.thread.id}`);
      } else {
        router.refresh();
      }
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Error de red al generar la imagen.";
      setMessages((current) => [
        ...current,
        {
          ...localMessageMeta("error"),
          role: "ASSISTANT",
          content: message,
          asset: null,
          attachment: null,
          error: true,
        },
      ]);
      setPending(false);
    }
  }

  async function removeAsset(assetId: string) {
    if (busyAssetId) return;
    setBusyAssetId(assetId);

    try {
      const formData = new FormData();
      formData.set("id", assetId);
      const result = await deleteGeneratedAssetAction(formData);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      setMessages((current) =>
        current.map((message) =>
          message.asset?.id === assetId ? { ...message, asset: null } : message,
        ),
      );
      toast.success(result.message ?? "Imagen eliminada.");
      router.refresh();
    } finally {
      setBusyAssetId(null);
    }
  }

  const scrollKey = `${messages.length}-${messages[messages.length - 1]?.content ?? ""}-${pending}`;

  return (
    <ChatPanel
      className="h-[calc(100dvh-15rem)] min-h-[500px] max-h-[820px]"
      header={
        <>
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-blue/10 text-brand-blue">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-brand-navy">Imágenes promocionales</p>
              <p className="truncate text-[11px] text-slate-400">
                Itera con instrucciones sobre la última imagen.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {hasPreviousImage ? <Badge tone="green">Iteración activa</Badge> : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/admin/imagenes?hilo=nueva")}
            >
              Nueva conversación
            </Button>
          </div>
        </>
      }
    >
      <ChatThread
        scrollKey={scrollKey}
        empty={
          <ChatEmptyState
            icon={<ImageIcon className="h-5 w-5 sm:h-6 sm:w-6" />}
            title="Genera una imagen"
            description="Describe la pieza. Después puedes pedir cambios y el agente reescribirá el prompt usando la imagen anterior como guía."
          >
            <div className="grid gap-2 sm:grid-cols-2">
              {presets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setInput(preset)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-[11px] font-semibold leading-5 text-slate-600 transition hover:border-brand-blue hover:text-brand-blue sm:text-xs"
                  title={preset}
                >
                  {preset}
                </button>
              ))}
            </div>
          </ChatEmptyState>
        }
      >
        {messages.map((message) => {
          const asset = message.asset;
          return (
            <ChatBubble
              key={message.id}
              role={message.role}
              className={
                message.error
                  ? "border border-red-200 bg-red-50 text-red-700 shadow-none"
                  : message.role === "ASSISTANT"
                    ? "w-full max-w-full sm:max-w-[92%]"
                    : undefined
              }
            >
              {message.role === "ASSISTANT" && message.content && !message.error ? (
                <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  <Wand2 className="h-3 w-3" />
                  Prompt
                </div>
              ) : null}
              <div className="whitespace-pre-wrap">{message.content}</div>

              {message.role === "USER" && message.attachment ? (
                <a
                  href={message.attachment.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block"
                >
                  <img
                    src={message.attachment.url}
                    alt={message.attachment.name ?? "Imagen guía"}
                    className="h-24 w-24 rounded-lg object-cover"
                  />
                </a>
              ) : null}

              {asset ? (
                <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="relative aspect-square w-full max-w-sm bg-brand-mist">
                    {asset.url ? (
                      <Image
                        src={asset.url}
                        alt={asset.prompt ?? "Imagen generada"}
                        fill
                        sizes="(max-width: 768px) 100vw, 420px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-slate-400">
                        Imagen no disponible
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 p-2">
                    {asset.url ? (
                      <a
                        href={asset.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-brand-blue hover:bg-brand-blue/5"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Abrir
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setInput(asset.prompt ?? message.content)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Usar prompt
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeAsset(asset.id)}
                      disabled={busyAssetId === asset.id}
                      className="ml-auto rounded-lg px-2 py-1 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      {busyAssetId === asset.id ? "Eliminando…" : "Eliminar"}
                    </button>
                  </div>
                </div>
              ) : message.role === "ASSISTANT" && !message.error ? (
                <p className="mt-2 text-xs italic text-slate-400">Imagen eliminada.</p>
              ) : null}
            </ChatBubble>
          );
        })}

        {pending ? (
          <ChatBubble role="ASSISTANT" className="w-full max-w-full sm:max-w-[92%]">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                <span className="absolute inset-0 animate-pulse bg-gradient-to-br from-slate-100 via-white to-slate-100" />
                <ImagePlus className="relative h-4 w-4 text-slate-400" />
              </span>
              Generando imagen… puede tardar hasta un minuto.
            </div>
          </ChatBubble>
        ) : null}
      </ChatThread>

      <ChatComposer
        value={input}
        onChange={setInput}
        onSubmit={() => void send()}
        pending={pending}
        disabled={imageProviders.length === 0}
        placeholder="Ej: hazla más oscura, sin texto y con el producto a la derecha…"
        submitLabel="Generar imagen"
        toolbar={
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {imageProviders.length > 0 ? (
              <>
                <select
                  value={providerId}
                  onChange={(event) => handleProviderChange(event.target.value)}
                  aria-label="Proveedor de imagen"
                  className="h-9 min-w-0 max-w-[190px] flex-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-600 outline-none focus:border-brand-blue sm:flex-none"
                >
                  {imageProviders.map((provider) => (
                    <option key={provider.configId} value={provider.configId}>
                      {provider.label} · {provider.provider}
                    </option>
                  ))}
                </select>
                <select
                  value={currentModel}
                  onChange={(event) => setModelId(event.target.value)}
                  aria-label="Modelo de imagen"
                  className="h-9 min-w-0 max-w-[190px] flex-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-600 outline-none focus:border-brand-blue sm:flex-none"
                >
                  {selectedProvider?.modelIds.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <p className="text-[11px] font-semibold text-amber-700">
                Configura un modelo de imagen en{" "}
                <a href="/admin/ia" className="underline">
                  Proveedores IA
                </a>
                .
              </p>
            )}

            <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-2 text-xs font-semibold text-slate-500 hover:border-brand-blue hover:text-brand-blue">
              <Upload className="h-3.5 w-3.5" />
              Guía
              <input
                key={referenceKey}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => setReference(event.target.files?.[0] ?? null)}
              />
            </label>

            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <input
                type="checkbox"
                checked={usePrevious}
                onChange={(event) => setUsePrevious(event.target.checked)}
                disabled={!hasPreviousImage}
                className="h-3.5 w-3.5 rounded border-slate-300 accent-brand-blue disabled:opacity-40"
              />
              Usar la anterior como guía
            </label>
          </div>
        }
        attachments={
          reference ? (
            <span className="inline-flex max-w-full items-center gap-2 rounded-lg bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-600">
              {referencePreview ? (
                <img
                  src={referencePreview}
                  alt={reference.name}
                  className="h-9 w-9 shrink-0 rounded object-cover"
                />
              ) : null}
              <span className="truncate">{reference.name}</span>
              <button
                type="button"
                onClick={() => {
                  setReference(null);
                  setReferenceKey((value) => value + 1);
                }}
                className="rounded-full p-0.5 hover:bg-white"
                aria-label="Quitar imagen guía"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ) : null
        }
        hint="La imagen se guarda en Cloudinary y queda disponible para el catálogo o redes."
      />
    </ChatPanel>
  );
}
