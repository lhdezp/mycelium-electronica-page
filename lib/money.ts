export function formatMoney(cents: number, currency = "ARS") {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format((cents ?? 0) / 100);
}

export function toCents(value: string | number) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.round(value * 100) : 0;
  }

  const raw = value.trim();
  if (!raw) return 0;

  // Acepta "120000.00", "120.000,50" y "120000,50".
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : raw.replace(/,/g, "");

  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round(numeric * 100);
}

export function centsToInput(cents: number) {
  return (cents / 100).toFixed(2);
}

export function percentFromCents(priceCents: number, discountCents: number) {
  if (priceCents <= 0) return 0;
  return Math.round((discountCents / priceCents) * 100);
}
