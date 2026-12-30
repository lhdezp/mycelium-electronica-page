/** Resolves relative asset paths (e.g. /logo.svg) against the request origin. */
export function absoluteAssetUrl(value: string | null | undefined, origin: string): string | null {
  if (!value) return null;
  try {
    const resolved = new URL(value, origin);
    if (resolved.protocol !== "https:" && resolved.protocol !== "http:") return null;
    return resolved.toString();
  } catch {
    return null;
  }
}
