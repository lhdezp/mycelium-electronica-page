import Decimal from "decimal.js";

export type CurrencyCode = "CUP" | "USD";
export type MoneyInput = number | string | Decimal | { toString(): string } | null | undefined;

export const BASE_CURRENCY: CurrencyCode = "CUP";

function toDecimal(value: MoneyInput): Decimal {
  if (value === null || value === undefined) return new Decimal(0);
  if (value instanceof Decimal) return value;
  if (typeof value === "number") {
    return Number.isFinite(value) ? new Decimal(value) : new Decimal(0);
  }
  const raw = String(value).trim();
  if (!raw) return new Decimal(0);

  // Accepts "120000.00", "120.000,50", "120000,50", and plain numbers.
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : raw.replace(/,/g, "");

  const n = Number(normalized);
  if (!Number.isFinite(n)) return new Decimal(0);
  return new Decimal(normalized);
}

export function parseMoney(value: MoneyInput): Decimal {
  return toDecimal(value);
}

export function roundMoney(value: MoneyInput): Decimal {
  return toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function moneyToNumber(value: MoneyInput): number {
  return roundMoney(value).toNumber();
}

export function moneyToString(value: MoneyInput): string {
  return roundMoney(value).toFixed(2);
}

/**
 * Formats an amount expressed in pesos (not cents). `currency` controls how the
 * amount is presented; values are always stored in CUP.
 */
export function formatMoney(amount: MoneyInput, currency: string = BASE_CURRENCY) {
  const code = (currency || BASE_CURRENCY).toUpperCase();
  const value = roundMoney(amount).toNumber();
  return new Intl.NumberFormat("es-419", {
    style: "currency",
    currency: code,
    currencyDisplay: "code",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function moneyToInput(amount: MoneyInput) {
  return roundMoney(amount).toFixed(2);
}

export function percentOf(price: MoneyInput, percent: MoneyInput) {
  return roundMoney(toDecimal(price).mul(toDecimal(percent)).div(100));
}

/** Converts CUP pesos to USD using "CUP per 1 USD". */
export function cupToUsd(cupAmount: MoneyInput, cupPerUsd: number) {
  if (!Number.isFinite(cupPerUsd) || cupPerUsd <= 0) return new Decimal(0);
  return roundMoney(toDecimal(cupAmount).div(cupPerUsd));
}

/** Converts USD pesos to CUP using "CUP per 1 USD". */
export function usdToCup(usdAmount: MoneyInput, cupPerUsd: number) {
  if (!Number.isFinite(cupPerUsd) || cupPerUsd <= 0) return new Decimal(0);
  return roundMoney(toDecimal(usdAmount).mul(cupPerUsd));
}

/**
 * Normalizes a price entered by an admin in either currency to the CUP amount
 * that the database stores.
 */
export function priceInputToCup(
  amount: MoneyInput,
  currency: string,
  cupPerUsd: number,
) {
  return (currency || BASE_CURRENCY).toUpperCase() === "USD"
    ? usdToCup(amount, cupPerUsd)
    : roundMoney(amount);
}

export function formatUsdEquivalent(cupAmount: MoneyInput, cupPerUsd: number) {
  return formatMoney(cupToUsd(cupAmount, cupPerUsd), "USD");
}

/**
 * Formats a price stored as CUP in the requested display currency.
 */
export function formatPriceFromCup(
  cupAmount: MoneyInput,
  currency: string = BASE_CURRENCY,
  cupPerUsd = 1,
) {
  const code = (currency || BASE_CURRENCY).toUpperCase();
  if (code === "USD") {
    return formatMoney(cupToUsd(cupAmount, cupPerUsd), "USD");
  }
  return formatMoney(cupAmount, "CUP");
}
