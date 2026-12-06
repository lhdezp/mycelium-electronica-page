"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Clock,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import type { CatalogItemView } from "@/types/catalog";
import { Price } from "@/components/currency/price";
import { useCartStore } from "@/stores/cart";
import { useUIStore } from "@/stores/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function ItemDetail({ item }: { item: CatalogItemView }) {
  const [quantity, setQuantity] = useState(1);
  const addItem = useCartStore((state) => state.addItem);
  const openCart = useUIStore((state) => state.openCart);

  const backHref = item.kind === "SERVICE" ? "/#servicios" : "/#catalogo";
  const lineTotal = useMemo(() => item.priceCents * quantity, [item.priceCents, quantity]);

  function addToCart(openDrawer = false) {
    addItem(
      {
        itemId: item.id,
        name: item.name,
        slug: item.slug,
        kind: item.kind,
        priceCents: item.priceCents,
        originalPriceCents: item.originalPriceCents,
        imageUrl: item.imageUrl,
        discountCents: item.discountCents,
        discountLabel: item.discountLabel,
      },
      quantity,
    );
    toast.success(`${quantity} x ${item.name} agregado al pedido`);
    if (openDrawer) openCart();
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href={backHref}
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-brand-blue"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver al catálogo
      </Link>

      <div className="mt-6 grid gap-10 lg:grid-cols-2 lg:items-start">
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-slate-200 bg-brand-mist">
          {item.imageUrl ? (
            <Image
              src={item.imageUrl}
              alt={item.name}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,rgba(3,135,209,0.18),transparent_45%),radial-gradient(circle_at_80%_80%,rgba(129,207,95,0.2),transparent_40%)]">
              {item.kind === "SERVICE" ? (
                <Wrench className="h-20 w-20 text-brand-blue/70" />
              ) : (
                <Package className="h-20 w-20 text-brand-blue/70" />
              )}
            </div>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={item.kind === "SERVICE" ? "green" : "blue"}>
              {item.kind === "SERVICE" ? "Servicio" : "Producto"}
            </Badge>
            <Badge tone="slate">{item.categoryName}</Badge>
            {item.discountCents > 0 ? <Badge tone="amber">Oferta vigente</Badge> : null}
          </div>

          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-brand-navy sm:text-4xl">
            {item.name}
          </h1>
          <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
            SKU {item.sku}
          </p>

          {item.description ? (
            <p className="mt-5 text-sm leading-7 text-slate-600">{item.description}</p>
          ) : null}

          <div className="mt-6 flex flex-wrap gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-xs font-semibold text-slate-600">
            {item.durationMinutes ? (
              <span className="inline-flex items-center gap-2">
                <Clock className="h-4 w-4 text-brand-blue" />
                Duración estimada: {item.durationMinutes} min
              </span>
            ) : null}
            {item.warrantyDays ? (
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-brand-circuit" />
                Garantía de {item.warrantyDays} días
              </span>
            ) : null}
            {item.kind === "PRODUCT" ? (
              <span className={item.inStock ? "text-brand-circuit" : "text-amber-600"}>
                {item.inStock ? "Disponible en sede" : "Consultar disponibilidad"}
              </span>
            ) : (
              <span className="text-brand-circuit">Se coordina turno por WhatsApp</span>
            )}
          </div>

          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-end justify-between gap-3">
              <div>
                {item.discountCents > 0 ? (
                  <Price
                    cents={item.originalPriceCents}
                    className="text-sm font-semibold text-slate-400 line-through"
                  />
                ) : null}
                <Price
                  cents={item.priceCents}
                  className="text-3xl font-extrabold tracking-tight text-brand-navy"
                />
                {item.discountLabel ? (
                  <p className="mt-1 text-xs font-bold text-brand-circuit">{item.discountLabel}</p>
                ) : null}
              </div>
              <div className="flex items-center rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                  className="p-2.5 text-slate-500 hover:text-brand-navy"
                  aria-label="Restar cantidad"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-9 text-center text-sm font-bold">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((value) => Math.min(99, value + 1))}
                  className="p-2.5 text-slate-500 hover:text-brand-navy"
                  aria-label="Sumar cantidad"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <Button onClick={() => addToCart(false)} variant="outline" size="lg" className="flex-1">
                <ShoppingBag className="h-4 w-4" />
                Agregar al pedido
              </Button>
              <Button onClick={() => addToCart(true)} variant="green" size="lg" className="flex-1">
                Comprar por WhatsApp
              </Button>
            </div>
            <p className="mt-3 text-center text-xs text-slate-500">
              Total por {quantity} {quantity === 1 ? "unidad" : "unidades"}:{" "}
              <Price cents={lineTotal} className="font-bold text-brand-navy" />
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
