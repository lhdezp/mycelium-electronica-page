"use client";

import Image from "next/image";
import Link from "next/link";
import { Clock, Package, ShieldCheck, Wrench } from "lucide-react";
import { toast } from "sonner";
import type { CatalogItemView } from "@/types/catalog";
import { Price } from "@/components/currency/price";
import { useCartStore } from "@/stores/cart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function CatalogCard({ item }: { item: CatalogItemView }) {
  const addItem = useCartStore((state) => state.addItem);
  const href = item.kind === "SERVICE" ? `/servicio/${item.slug}` : `/producto/${item.slug}`;

  function add() {
    addItem({
      itemId: item.id,
      name: item.name,
      slug: item.slug,
      kind: item.kind,
      priceCents: item.priceCents,
      originalPriceCents: item.originalPriceCents,
      imageUrl: item.imageUrl,
      discountCents: item.discountCents,
      discountLabel: item.discountLabel,
    });
    toast.success(`${item.name} agregado al pedido`);
  }

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:border-brand-blue/40 hover:shadow-xl hover:shadow-brand-navy/5">
      <Link href={href} className="relative block aspect-[4/3] overflow-hidden bg-brand-mist">
        {item.imageUrl ? (
          <Image
            src={item.imageUrl}
            alt={item.name}
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover transition duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,rgba(3,135,209,0.18),transparent_45%),radial-gradient(circle_at_80%_80%,rgba(129,207,95,0.2),transparent_40%)]">
            {item.kind === "SERVICE" ? (
              <Wrench className="h-12 w-12 text-brand-blue/70" />
            ) : (
              <Package className="h-12 w-12 text-brand-blue/70" />
            )}
          </div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-2">
          <Badge tone={item.kind === "SERVICE" ? "green" : "blue"}>
            {item.kind === "SERVICE" ? "Servicio" : "Producto"}
          </Badge>
          {item.discountCents > 0 ? <Badge tone="amber">Oferta</Badge> : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
          {item.categoryName}
        </p>
        <Link href={href} className="mt-1">
          <h3 className="line-clamp-2 text-base font-extrabold leading-snug text-brand-navy transition group-hover:text-brand-blue">
            {item.name}
          </h3>
        </Link>
        {item.description ? (
          <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-500">{item.description}</p>
        ) : null}

        <div className="mt-3 flex flex-wrap gap-3 text-[11px] font-semibold text-slate-500">
          {item.durationMinutes ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-brand-blue" />
              {item.durationMinutes} min
            </span>
          ) : null}
          {item.warrantyDays ? (
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-circuit" />
              {item.warrantyDays} días de garantía
            </span>
          ) : null}
          {item.kind === "PRODUCT" ? (
            <span className={item.inStock ? "text-brand-circuit" : "text-amber-600"}>
              {item.inStock ? "Disponible" : "Consultar stock"}
            </span>
          ) : null}
        </div>

        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div>
            {item.discountCents > 0 ? (
              <Price
                cents={item.originalPriceCents}
                className="text-xs font-semibold text-slate-400 line-through"
              />
            ) : null}
            <Price
              cents={item.priceCents}
              className="text-xl font-extrabold tracking-tight text-brand-navy"
            />
          </div>
          <Button type="button" onClick={add} variant="green" size="sm" className="shrink-0">
            Agregar
          </Button>
        </div>
      </div>
    </article>
  );
}
