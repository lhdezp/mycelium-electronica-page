import "server-only";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { checkRateLimit } from "@/lib/ai/rate-limit";
import { ApiError } from "@/lib/api/v1/http";
import {
  can,
  loadCurrentUserById,
  type CurrentUser,
} from "@/lib/auth/current-user";
import type { PermissionKey } from "@/lib/permissions";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_DAYS,
} from "@/lib/mobile-auth/config";
import {
  generateRefreshToken,
  hashRefreshToken,
  newSessionFamilyId,
  refreshTokenExpiresAt,
  signAccessToken,
  verifyAccessToken,
} from "@/lib/mobile-auth/tokens";

export type DeviceInfo = {
  label?: string;
  platform?: "android" | "ios" | "web" | "unknown";
  appVersion?: string;
};

export type MobileTokens = {
  tokenType: "Bearer";
  accessToken: string;
  refreshToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
  /** Refresh token lifetime in days. */
  refreshExpiresInDays: number;
};

export type MobileAuthResult = {
  tokens: MobileTokens;
  user: CurrentUser;
};

export type MobileAuthContext = {
  user: CurrentUser;
  sessionId: string;
};

const INVALID_REFRESH_MESSAGE = "La sesión ya no es válida. Inicia sesión nuevamente.";

function sanitizeDevice(device: DeviceInfo | undefined) {
  return {
    deviceLabel: device?.label?.trim().slice(0, 80) || null,
    platform: device?.platform ?? null,
    appVersion: device?.appVersion?.trim().slice(0, 30) || null,
  };
}

async function revokeFamily(familyId: string): Promise<void> {
  await db.mobileSession.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

async function issueSessionTokens(params: {
  userId: string;
  familyId: string;
  device: DeviceInfo | undefined;
}): Promise<{ sessionId: string; tokens: MobileTokens }> {
  const refreshToken = generateRefreshToken();
  const session = await db.mobileSession.create({
    data: {
      userId: params.userId,
      familyId: params.familyId,
      refreshTokenHash: hashRefreshToken(refreshToken),
      ...sanitizeDevice(params.device),
      expiresAt: refreshTokenExpiresAt(),
    },
    select: { id: true },
  });

  const accessToken = await signAccessToken({
    userId: params.userId,
    sessionId: session.id,
  });

  return {
    sessionId: session.id,
    tokens: {
      tokenType: "Bearer",
      accessToken,
      refreshToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshExpiresInDays: REFRESH_TOKEN_TTL_DAYS,
    },
  };
}

/**
 * Validates credentials, applies login rate limits and starts a new token
 * family (one per login/device). Failures always return the same message so
 * callers cannot tell whether the username exists or the account is inactive.
 */
export async function loginMobile(params: {
  username: string;
  password: string;
  device?: DeviceInfo;
  ip: string;
}): Promise<MobileAuthResult> {
  const username = params.username.trim().toLowerCase();

  const [byIp, byUser] = await Promise.all([
    checkRateLimit(`mobile-login:ip:${params.ip}`, 20, 10).catch(() => ({ allowed: true })),
    checkRateLimit(`mobile-login:user:${username}`, 10, 10).catch(() => ({ allowed: true })),
  ]);
  if (!byIp.allowed || !byUser.allowed) {
    throw ApiError.rateLimited(
      "Demasiados intentos de inicio de sesión. Espera unos minutos e intenta nuevamente.",
    );
  }

  const user = await db.user.findUnique({ where: { username } });
  if (!user) {
    throw new ApiError(401, "invalid_credentials", "Usuario o contraseña incorrectos.");
  }

  const passwordValid = await bcrypt.compare(params.password, user.passwordHash);
  if (!passwordValid || !user.isActive) {
    throw new ApiError(401, "invalid_credentials", "Usuario o contraseña incorrectos.");
  }

  const currentUser = await loadCurrentUserById(user.id);
  if (!currentUser) {
    throw new ApiError(401, "invalid_credentials", "Usuario o contraseña incorrectos.");
  }

  const { tokens } = await issueSessionTokens({
    userId: user.id,
    familyId: newSessionFamilyId(),
    device: params.device,
  });

  await db.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  // Housekeeping: drop expired rows so the table does not grow forever.
  await db.mobileSession
    .deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } })
    .catch(() => undefined);

  return { tokens, user: currentUser };
}

/**
 * Rotates a refresh token. Every refresh creates a new session row and
 * revokes the previous one. Presenting an already-rotated token is treated as
 * reuse and revokes the whole family.
 */
export async function refreshMobileSession(refreshToken: string): Promise<MobileAuthResult> {
  const existing = await db.mobileSession.findUnique({
    where: { refreshTokenHash: hashRefreshToken(refreshToken) },
    include: { user: { select: { id: true, isActive: true } } },
  });

  if (!existing) {
    throw new ApiError(401, "invalid_refresh_token", INVALID_REFRESH_MESSAGE);
  }

  const now = new Date();

  if (existing.revokedAt || existing.replacedBySessionId) {
    await revokeFamily(existing.familyId);
    throw new ApiError(401, "invalid_refresh_token", INVALID_REFRESH_MESSAGE);
  }

  if (existing.expiresAt <= now || !existing.user.isActive) {
    await revokeFamily(existing.familyId);
    throw new ApiError(401, "invalid_refresh_token", INVALID_REFRESH_MESSAGE);
  }

  const newRefreshToken = generateRefreshToken();
  let nextSessionId: string;

  try {
    nextSessionId = await db.$transaction(async (tx) => {
      // Claim the old row atomically: only one concurrent refresh can rotate it.
      const claimed = await tx.mobileSession.updateMany({
        where: {
          id: existing.id,
          revokedAt: null,
          replacedBySessionId: null,
          expiresAt: { gt: now },
        },
        data: { revokedAt: now },
      });
      if (claimed.count === 0) {
        throw new Error("REFRESH_TOKEN_RACE");
      }

      const next = await tx.mobileSession.create({
        data: {
          userId: existing.userId,
          familyId: existing.familyId,
          refreshTokenHash: hashRefreshToken(newRefreshToken),
          deviceLabel: existing.deviceLabel,
          platform: existing.platform,
          appVersion: existing.appVersion,
          expiresAt: refreshTokenExpiresAt(),
        },
        select: { id: true },
      });

      await tx.mobileSession.update({
        where: { id: existing.id },
        data: { replacedBySessionId: next.id },
      });

      return next.id;
    });
  } catch (error) {
    if (error instanceof Error && error.message === "REFRESH_TOKEN_RACE") {
      await revokeFamily(existing.familyId);
      throw new ApiError(401, "invalid_refresh_token", INVALID_REFRESH_MESSAGE);
    }
    throw error;
  }

  const user = await loadCurrentUserById(existing.userId);
  if (!user) {
    await db.mobileSession.updateMany({
      where: { familyId: existing.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw new ApiError(401, "invalid_refresh_token", INVALID_REFRESH_MESSAGE);
  }

  const accessToken = await signAccessToken({
    userId: user.id,
    sessionId: nextSessionId,
  });

  return {
    tokens: {
      tokenType: "Bearer",
      accessToken,
      refreshToken: newRefreshToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshExpiresInDays: REFRESH_TOKEN_TTL_DAYS,
    },
    user,
  };
}

/**
 * Revokes the token family that owns this refresh token (the device session).
 * Idempotent: unknown or already revoked tokens succeed silently.
 */
export async function logoutMobileSession(refreshToken: string | undefined): Promise<void> {
  if (!refreshToken) return;
  const session = await db.mobileSession.findUnique({
    where: { refreshTokenHash: hashRefreshToken(refreshToken) },
    select: { familyId: true },
  });
  if (!session) return;
  await revokeFamily(session.familyId);
}

/** Revokes every mobile session of a user (deactivation, password change). */
export async function revokeMobileSessionsForUser(userId: string): Promise<void> {
  await db.mobileSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

/**
 * Authenticates a mobile API request. The JWT is verified first and the
 * session/user rows are re-read on every request, so revocations, role
 * changes and deactivations take effect immediately.
 */
export async function requireMobileAuth(request: Request): Promise<MobileAuthContext> {
  const token = bearerToken(request);
  if (!token) throw ApiError.unauthorized("Falta el token de acceso.");

  const claims = await verifyAccessToken(token);
  if (!claims) throw ApiError.unauthorized();

  const session = await db.mobileSession.findUnique({
    where: { id: claims.sessionId },
    select: {
      id: true,
      userId: true,
      revokedAt: true,
      expiresAt: true,
      user: { select: { isActive: true } },
    },
  });

  if (
    !session ||
    session.userId !== claims.userId ||
    session.revokedAt ||
    session.expiresAt <= new Date() ||
    !session.user.isActive
  ) {
    throw ApiError.unauthorized();
  }

  const user = await loadCurrentUserById(claims.userId);
  if (!user) throw ApiError.unauthorized();

  // Throttled activity touch: at most one write every five minutes per session.
  const touchBefore = new Date(Date.now() - 5 * 60 * 1000);
  await db.mobileSession
    .updateMany({
      where: {
        id: session.id,
        OR: [{ lastUsedAt: null }, { lastUsedAt: { lt: touchBefore } }],
      },
      data: { lastUsedAt: new Date() },
    })
    .catch(() => undefined);

  return { user, sessionId: session.id };
}

export function requireMobilePermission(user: CurrentUser, permission: PermissionKey) {
  if (!can(user, permission)) {
    throw ApiError.forbidden();
  }
}
