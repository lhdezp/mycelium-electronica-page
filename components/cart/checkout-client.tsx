"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Loader2, MessageCircle, ShieldCheck, ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useCartStore } from "@/stores/cart";
import { Price } from "@/components/currency/price";
import { buildWhatsAppMessage, whatsappUrl } from "@/lib/whatsapp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type PricedLine = {
  itemId: string;
  name: string;
  slug: string;
  kind: "PRODUCT" | "SERVICE";
  quantity: number;
  unitPrice: number;
  originalUnitPrice: number;
  discount: number;
  discountLabel: string | null;
  lineTotal: number;
  imageUrl: string | null;
  inStock: boolean;
};

type Pricing = {
  lines: PricedLine[];
  subtotal: number;
  discount: number;
  total: number;
  warnings: string[];
};

export function CheckoutClient({
  whatsapp,
  businessName,
  currency,
  cupPerUsd,
}: {
  whatsapp: string;
  businessName: string;
  currency: string;
  cupPerUsd: number;
}) {
  const items = useCartStore((state) => state.items);
  const setQuantity = useCartStore((state) => state.setQuantity);
  const removeItem = useCartStore((state) => state.removeItem);
  const clear = useCartStore((state) => state.clear);
  const replaceItems = useCartStore((state) => state.replaceItems);

  const [pricing, setPricing] = useState<Pricing | null>(null);
  const [loading, setLoading] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [notes, setNotes] = useState("");
  const signature = useRef("");
  const itemsSignature = items.map((item) => `${item.itemId}:${item.quantity}`).join("|");

  useEffect(() => {
    if (items.length === 0) {
      signature.current = "";
      return;
    }
    if (signature.current === itemsSignature) return;
    signature.current = itemsSignature;

    let cancelled = false;
    setLoading(true);
    fetch("/api/cart/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: items.map((item) => ({ itemId: item.itemId, quantity: item.quantity })),
      }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("validate failed");
        return (await response.json()) as Pricing;
      })
      .then((data) => {
        if (cancelled) return;
        setPricing(data);
        const availableIds = new Set(data.lines.map((line) => line.itemId));
        const next = items.filter((item) => availableIds.has(item.itemId));
        if (next.length !== items.length) replaceItems(next);
      })
      .catch(() => {
        if (cancelled) return;
        toast.error("No pudimos validar el pedido. Revisa los precios antes de enviarlo.");
        setPricing(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsSignature]);

  const hasItems = items.length > 0;
  const lines = useMemo(
    () => (items.length > 0 ? pricing?.lines ?? [] : []),
    [items.length, pricing],
  );
  const subtotal = hasItems ? pricing?.subtotal ?? 0 : 0;
  const discount = hasItems ? pricing?.discount ?? 0 : 0;
  const total = hasItems ? pricing?.total ?? 0 : 0;
  const showLoading = loading && hasItems;

  const message = useMemo(
    () =>
      buildWhatsAppMessage({
        lines: lines.map((line) => ({
          name: line.name,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discount: line.discount,
        })),
        subtotal: subtotal,
        discount: discount,
        total: total,
        currency,
        cupPerUsd,
        customerName: customerName.trim() || undefined,
        notes: notes.trim() || undefined,
        businessName,
      }),
    [lines, subtotal, discount, total, currency, cupPerUsd, customerName, notes, businessName],
  );

  function sendOrder() {
    if (!lines.length || loading || !pricing) return;
    if (lines.some((line) => !line.inStock)) {
      toast.warning("Hay ítems sin stock suficiente. Puedes enviarlo de todos modos para consultar.");
    }
    const url = whatsappUrl(whatsapp, message);
    window.open(url, "_blank", "noopener,noreferrer");
    toast.success("Pedido preparado. Termina el envío en WhatsApp.");
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6 lg:px-8">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-brand-mist text-brand-blue">
          <ShoppingBag className="h-9 w-9" />
        </div>
        <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-brand-navy">
          Tu pedido está vacío
        </h1>
        <p className="mt-3 text-sm text-slate-500">
          Explora el catálogo, agrega productos o servicios y vuelve para enviarlo por WhatsApp.
        </p>
        <Link href="/#catalogo" className="mt-6 inline-block">
          <Button variant="green" size="lg">
            Ver catálogo
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href="/#catalogo"
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-brand-blue"
      >
        <ArrowLeft className="h-4 w-4" />
        Seguir viendo el catálogo
      </Link>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-brand-navy sm:text-4xl">
            Finalizar pedido
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Revisa el detalle y envíanos el pedido por WhatsApp. No se cobra nada en la web.
          </p>
        </div>
        {showLoading ? (
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-brand-blue">
            <Loader2 className="h-4 w-4 animate-spin" />
            Actualizando precios
          </span>
        ) : null}
      </div>

      {pricing?.warnings?.length ? (
        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-900">
          {pricing.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <div className="space-y-4">
          {lines.map((line) => (
            <article
              key={line.itemId}
              className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-brand-mist">
                {line.imageUrl ? (
                  <Image
                    src={line.imageUrl}
                    alt={line.name}
                    fill
                    sizes="96px"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-brand-blue">
                    <ShoppingBag className="h-8 w-8" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                      {line.kind === "SERVICE" ? "Servicio" : "Producto"}
                    </p>
                    <h2 className="mt-0.5 text-base font-extrabold text-brand-navy">{line.name}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(line.itemId)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    aria-label={`Quitar ${line.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                  <div className="flex items-center rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setQuantity(line.itemId, line.quantity - 1)}
                      className="px-2.5 py-1.5 text-slate-500 hover:text-brand-navy"
                      aria-label="Restar"
                    >
                      -
                    </button>
                    <span className="min-w-8 text-center text-xs font-bold">{line.quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity(line.itemId, line.quantity + 1)}
                      className="px-2.5 py-1.5 text-slate-500 hover:text-brand-navy"
                      aria-label="Sumar"
                    >
                      +
                    </button>
                  </div>
                  <div className="text-right">
                    {line.discount > 0 ? (
                      <p className="text-[11px] font-semibold text-brand-circuit">
                        {line.discountLabel}
                      </p>
                    ) : null}
                    {!line.inStock ? (
                      <p className="text-[11px] font-semibold text-amber-600">
                        Stock insuficiente, consultar
                      </p>
                    ) : null}
                    <p className="text-lg font-extrabold text-brand-navy">
                      <Price cents={line.lineTotal} />
                    </p>
                    <p className="text-[11px] text-slate-400">
                      <Price cents={line.unitPrice} /> c/u
                    </p>
                  </div>
                </div>
              </div>
            </article>
          ))}

          <button
            type="button"
            onClick={() => {
              clear();
              signature.current = "";
            }}
            className="text-xs font-semibold text-slate-400 hover:text-red-600"
          >
            Vaciar pedido
          </button>
        </div>

        <aside className="rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-24">
          <h2 className="text-lg font-extrabold text-brand-navy">Resumen</h2>
          <div className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between text-slate-500">
              <span>Subtotal</span>
              <Price cents={subtotal} />
            </div>
            {discount > 0 ? (
              <div className="flex justify-between font-semibold text-brand-circuit">
                <span>Descuento</span>
                <span>-<Price cents={discount} /></span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-slate-100 pt-3 text-lg font-extrabold text-brand-navy">
              <span>Total</span>
              <Price cents={total} />
            </div>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <Label htmlFor="customerName">Tu nombre</Label>
              <Input
                id="customerName"
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
                placeholder="Nombre y apellido"
                autoComplete="name"
              />
            </div>
            <div>
              <Label htmlFor="notes">Notas para el taller</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Modelo del equipo, falla, horario de contacto..."
                rows={3}
              />
            </div>
          </div>

          <Button
            onClick={sendOrder}
            variant="green"
            size="lg"
            className="mt-5 w-full"
            disabled={!lines.length || loading || !pricing}
            title={!lines.length
              ? "Tu pedido está vacío"
              : loading
                ? "Esperando la validación de precios…"
                : !pricing
                  ? "Reintentá el pedido: la validación de precios falló."
                  : undefined}
          >
            {loading && pricing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <MessageCircle className="h-4 w-4" />
            )}
            {loading && pricing ? "Actualizando pedido…" : "Enviar pedido por WhatsApp"}
          </Button>

          <p className="mt-3 flex items-start gap-2 text-[11px] leading-5 text-slate-500">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-circuit" />
            El pedido se confirma por WhatsApp. La disponibilidad y el precio final se validan con
            el taller.
          </p>
        </aside>
      </div>
    </div>
  );
}
