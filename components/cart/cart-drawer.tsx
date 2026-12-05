"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { useEffect } from "react";
import { useUIStore } from "@/stores/ui";
import { useCartStore, cartSubtotal, cartDiscount, cartTotal } from "@/stores/cart";
import { formatMoney } from "@/lib/money";
import { Button } from "@/components/ui/button";

export function CartDrawer() {
  const open = useUIStore((state) => state.cartOpen);
  const close = useUIStore((state) => state.closeCart);
  const items = useCartStore((state) => state.items);
  const removeItem = useCartStore((state) => state.removeItem);
  const setQuantity = useCartStore((state) => state.setQuantity);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [open, close]);

  if (!open) return null;

  const subtotal = cartSubtotal(items);
  const discount = cartDiscount(items);
  const total = cartTotal(items);

  return (
    <div className="fixed inset-0 z-[60]">
      <button
        type="button"
        aria-label="Cerrar carrito"
        className="absolute inset-0 bg-brand-navy/45 backdrop-blur-[2px]"
        onClick={close}
      />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-brand-blue" />
            <h2 className="text-lg font-extrabold text-brand-navy">Tu pedido</h2>
          </div>
          <button
            type="button"
            onClick={close}
            className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
            <div className="rounded-full bg-brand-mist p-5 text-brand-blue">
              <ShoppingBag className="h-8 w-8" />
            </div>
            <div>
              <p className="text-lg font-extrabold text-brand-navy">Todavía no agregaste nada</p>
              <p className="mt-1 text-sm text-slate-500">
                Recorré el catálogo y armá tu pedido en un minuto.
              </p>
            </div>
            <Button onClick={close} variant="green">
              Ver catálogo
            </Button>
          </div>
        ) : (
          <>
            <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {items.map((item) => (
                <div key={item.itemId} className="flex gap-3 rounded-2xl border border-slate-100 p-3">
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-brand-mist">
                    {item.imageUrl ? (
                      <Image
                        src={item.imageUrl}
                        alt={item.name}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-brand-blue">
                        <ShoppingBag className="h-7 w-7" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="line-clamp-2 text-sm font-bold text-brand-navy">{item.name}</p>
                        <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          {item.kind === "SERVICE" ? "Servicio" : "Producto"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.itemId)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Quitar ${item.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex items-center rounded-lg border border-slate-200">
                        <button
                          type="button"
                          onClick={() => setQuantity(item.itemId, item.quantity - 1)}
                          className="p-1.5 text-slate-500 hover:text-brand-navy"
                          aria-label="Restar"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-7 text-center text-xs font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => setQuantity(item.itemId, item.quantity + 1)}
                          className="p-1.5 text-slate-500 hover:text-brand-navy"
                          aria-label="Sumar"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-extrabold text-brand-navy">
                          {formatMoney(item.priceCents * item.quantity)}
                        </p>
                        {item.discountCents ? (
                          <p className="text-[11px] font-semibold text-brand-circuit">
                            {item.discountLabel}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <footer className="border-t border-slate-100 px-5 py-4">
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal</span>
                  <span>{formatMoney(subtotal)}</span>
                </div>
                {discount > 0 ? (
                  <div className="flex justify-between font-semibold text-brand-circuit">
                    <span>Descuento</span>
                    <span>-{formatMoney(discount)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between pt-2 text-base font-extrabold text-brand-navy">
                  <span>Total</span>
                  <span>{formatMoney(total)}</span>
                </div>
              </div>
              <Link href="/carrito" onClick={close} className="mt-4 block">
                <Button className="w-full" variant="green" size="lg">
                  Finalizar pedido
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <button
                type="button"
                onClick={close}
                className="mt-2 w-full py-2 text-xs font-semibold text-slate-500 hover:text-brand-navy"
              >
                Seguir viendo el catálogo
              </button>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
