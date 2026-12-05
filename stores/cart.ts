"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type CartItem = {
  itemId: string;
  name: string;
  slug: string;
  kind: "PRODUCT" | "SERVICE";
  priceCents: number;
  originalPriceCents: number;
  quantity: number;
  imageUrl?: string | null;
  discountCents?: number;
  discountLabel?: string | null;
};

type CartState = {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  removeItem: (itemId: string) => void;
  setQuantity: (itemId: string, quantity: number) => void;
  clear: () => void;
  replaceItems: (items: CartItem[]) => void;
};

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      addItem: (item, quantity = 1) =>
        set((state) => {
          const existing = state.items.find((entry) => entry.itemId === item.itemId);
          if (existing) {
            return {
              items: state.items.map((entry) =>
                entry.itemId === item.itemId
                  ? { ...entry, ...item, quantity: entry.quantity + quantity }
                  : entry,
              ),
            };
          }
          return { items: [...state.items, { ...item, quantity }] };
        }),
      removeItem: (itemId) =>
        set((state) => ({ items: state.items.filter((entry) => entry.itemId !== itemId) })),
      setQuantity: (itemId, quantity) =>
        set((state) => ({
          items:
            quantity <= 0
              ? state.items.filter((entry) => entry.itemId !== itemId)
              : state.items.map((entry) =>
                  entry.itemId === itemId ? { ...entry, quantity } : entry,
                ),
        })),
      clear: () => set({ items: [] }),
      replaceItems: (items) => set({ items }),
    }),
    {
      name: "mycelium-cart",
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

export function cartSubtotal(items: CartItem[]) {
  return items.reduce((total, item) => total + item.originalPriceCents * item.quantity, 0);
}

export function cartDiscount(items: CartItem[]) {
  return items.reduce(
    (total, item) =>
      total + Math.max(0, item.originalPriceCents - item.priceCents) * item.quantity,
    0,
  );
}

export function cartTotal(items: CartItem[]) {
  return items.reduce((total, item) => total + item.priceCents * item.quantity, 0);
}

export function cartCount(items: CartItem[]) {
  return items.reduce((total, item) => total + item.quantity, 0);
}
