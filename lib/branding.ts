/** Default brand palette used by the web and exposed to mobile clients. */
export const DEFAULT_BRANDING = {
  primary: "#0387D1",
  accent: "#81CF5F",
  navy: "#0C2235",
} as const;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function isHexColor(value: string | null | undefined): value is string {
  return typeof value === "string" && HEX_COLOR.test(value.trim());
}

/** Returns a normalized uppercase hex color or the fallback when invalid. */
export function normalizeHexColor(value: string | null | undefined, fallback: string): string {
  if (!isHexColor(value)) return fallback;
  return value.trim().toUpperCase();
}
