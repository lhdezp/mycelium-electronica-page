export type CurrencyCode = "CUP" | "USD";

export const BASE_CURRENCY: CurrencyCode = "CUP";

/**
 * Formats an amount expressed in cents. The database always stores prices in
 * CUP cents; `currency` only controls how the amount is presented.
 */
export function formatMoney(cents: number, currency: string = BASE_CURRENCY) {
  const code = (currency || BASE_CURRENCY).toUpperCase();
  const amount = (cents ?? 0) / 100;
  const isCup = code === "CUP";

  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: code,
    currencyDisplay: "code",
    minimumFractionDigits: isCup ? 0 : 2,
    maximumFractionDigits: isCup ? 0 : 2,
  }).format(amount);
}

export function toCents(value: string | number) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.round(value * 100) : 0;
  }

  const raw = value.trim();
  if (!raw) return 0;

  // Accepts "120000.00", "120.000,50" and "120000,50".
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : raw.replace(/,/g, "");

  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round(numeric * 100);
}

export function centsToInput(cents: number, currency: string = BASE_CURRENCY) {
  return (cents / 100).toFixed(currency.toUpperCase() === "CUP" ? 0 : 2);
}

export function percentFromCents(priceCents: number, discountCents: number) {
  if (priceCents <= 0) return 0;
  return Math.round((discountCents / priceCents) * 100);
}

/** Converts CUP cents to USD cents using "CUP per 1 USD". */
export function cupCentsToUsdCents(cupCents: number, cupPerUsd: number) {
  if (!Number.isFinite(cupPerUsd) || cupPerUsd <= 0) return 0;
  return Math.round((cupCents ?? 0) / cupPerUsd);
}

/** Converts USD cents to CUP cents using "CUP per 1 USD". */
export function usdCentsToCupCents(usdCents: number, cupPerUsd: number) {
  if (!Number.isFinite(cupPerUsd) || cupPerUsd <= 0) return 0;
  return Math.round((usdCents ?? 0) * cupPerUsd);
}

/**
 * Normalizes a price entered by an admin in either currency to the CUP cents
 * that the database stores.
 */
export function priceInputToCupCents(
  amountCents: number,
  currency: string,
  cupPerUsd: number,
) {
  return (currency || BASE_CURRENCY).toUpperCase() === "USD"
    ? usdCentsToCupCents(amountCents, cupPerUsd)
    : amountCents;
}

export function formatUsdEquivalent(cupCents: number, cupPerUsd: number) {
  return formatMoney(cupCentsToUsdCents(cupCents, cupPerUsd), "USD");
}

/**
 * Formats a price stored as CUP cents in the requested display currency.
 *
 * `formatMoney` assumes the cents already belong to `currency`; this helper
 * first converts the CUP cents to USD when the primary currency is USD, so the
 * amount shown is never a CUP value labelled as dollars.
 */
export function formatPriceFromCup(
  cupCents: number,
  currency: string = BASE_CURRENCY,
  cupPerUsd = 1,
) {
  const code = (currency || BASE_CURRENCY).toUpperCase();
  if (code === "USD") {
    return formatMoney(cupCentsToUsdCents(cupCents, cupPerUsd), "USD");
  }
  return formatMoney(cupCents, "CUP");
}
