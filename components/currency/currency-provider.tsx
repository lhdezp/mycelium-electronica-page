"use client";

import { createContext, useContext } from "react";

export type CurrencyConfig = {
  currency: string;
  cupPerUsd: number;
  showUsd: boolean;
};

const defaultValue: CurrencyConfig = {
  currency: "CUP",
  cupPerUsd: 1,
  showUsd: true,
};

const CurrencyContext = createContext<CurrencyConfig>(defaultValue);

export function CurrencyProvider({
  value,
  children,
}: {
  value: CurrencyConfig;
  children: React.ReactNode;
}) {
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
