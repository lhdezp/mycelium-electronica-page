import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  MOBILE_TOKEN_AUDIENCE,
  MOBILE_TOKEN_ISSUER,
  REFRESH_TOKEN_TTL_DAYS,
  getMobileAuthSecret,
} from "@/lib/mobile-auth/config";

export type AccessTokenClaims = {
  userId: string;
  sessionId: string;
};

export async function signAccessToken(claims: AccessTokenClaims): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000);
  return new SignJWT({ sid: claims.sessionId, typ: "access" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(claims.userId)
    .setIssuer(MOBILE_TOKEN_ISSUER)
    .setAudience(MOBILE_TOKEN_AUDIENCE)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + ACCESS_TOKEN_TTL_SECONDS)
    .sign(getMobileAuthSecret());
}

export async function verifyAccessToken(token: string): Promise<AccessTokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getMobileAuthSecret(), {
      issuer: MOBILE_TOKEN_ISSUER,
      audience: MOBILE_TOKEN_AUDIENCE,
      algorithms: ["HS256"],
      clockTolerance: 5,
    });
    if (
      payload.typ !== "access" ||
      typeof payload.sub !== "string" ||
      typeof payload.sid !== "string" ||
      !payload.sub ||
      !payload.sid
    ) {
      return null;
    }
    return { userId: payload.sub, sessionId: payload.sid };
  } catch {
    // Covers invalid signatures, expired tokens and misconfiguration.
    return null;
  }
}

/** Opaque, high-entropy refresh token. Only its SHA-256 hash is stored. */
export function generateRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newSessionFamilyId(): string {
  return randomUUID();
}

export function refreshTokenExpiresAt(): Date {
  return new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
}
