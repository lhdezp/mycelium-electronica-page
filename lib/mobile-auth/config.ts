import "server-only";
import { ApiError } from "@/lib/api/v1/http";

export const MOBILE_API_VERSION = 1;

/** Seconds an access token stays valid before the client must refresh it. */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

/** Days a refresh token stays valid before requiring a new login. */
export const REFRESH_TOKEN_TTL_DAYS = 30;

export const MOBILE_TOKEN_ISSUER = "mycelium-api";
export const MOBILE_TOKEN_AUDIENCE = "mycelium-mobile";

/** Minimum app version accepted by this backend (semver). */
export function getMinAppVersion(): string {
  const configured = process.env.MOBILE_MIN_APP_VERSION?.trim();
  return configured || "1.0.0";
}

/**
 * Returns the signing key for mobile access tokens. Reuses AUTH_SECRET (the
 * web Auth.js secret) unless MOBILE_AUTH_SECRET is set as an override. Token
 * domains stay separated by issuer, audience and format (JWS HS256 here,
 * Auth.js uses its own encrypted session cookie).
 */
export function getMobileAuthSecret(): Uint8Array {
  const secret = process.env.MOBILE_AUTH_SECRET?.trim() || process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw ApiError.serviceUnavailable(
      "La autenticación móvil no está configurada en el servidor.",
    );
  }
  return new TextEncoder().encode(secret);
}
