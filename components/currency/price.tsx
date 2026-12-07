"use client";

import { formatPriceFromCup, formatUsdEquivalent } from "@/lib/money";
import { cn } from "@/lib/utils";
import { useCurrency } from "@/components/currency/currency-provider";

export function Price({
  amount,
  cents,
  className,
  usdClassName,
}: {
  amount?: number | string;
  /** @deprecated use amount */
  cents?: number | string;
  className?: string;
  usdClassName?: string;
}) {
  const { currency, cupPerUsd, showUsd } = useCurrency();
  const value = amount ?? cents ?? 0;
  const primary = formatPriceFromCup(value, currency, cupPerUsd);
  // When the primary currency is already USD there is nothing extra to show.
  const showEquivalent = showUsd && currency.toUpperCase() === "CUP" && cupPerUsd > 0;

  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-x-1.5", className)}>
      <span>{primary}</span>
      {showEquivalent ? (
        <span className={cn("text-[0.72em] font-semibold text-slate-400", usdClassName)}>
          ≈ {formatUsdEquivalent(value, cupPerUsd)}
        </span>
      ) : null}
    </span>
  );
}
