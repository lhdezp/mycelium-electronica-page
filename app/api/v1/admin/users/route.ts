import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { revokeMobileSessionsForUser } from "@/lib/mobile-auth/sessions";
import {
  ADMIN_ONLY_PERMISSIONS,
  PERMISSION_GROUPS,
  PERMISSION_OPTIONS,
  WORKER_DEFAULT_PERMISSIONS,
} from "@/lib/permissions";
import {
  asBoolean,
  assertAdmin,
  jsonBody,
  requireStaffPermission,
  trimmed,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

const PERMISSIONS = PERMISSION_OPTIONS.map((option) => option.key) as string[];

type PermissionValue = (typeof PERMISSION_OPTIONS)[number]["key"];

type LocationAccessInput = { locationId: string; canWrite: boolean };

function parsePermissions(value: unknown): PermissionValue[] {
  const values = Array.isArray(value) ? value.map((entry) => String(entry ?? "")) : [];
  return PERMISSIONS.filter((permission) => values.includes(permission)) as PermissionValue[];
}

function parseLocationAccess(body: Record<string, unknown>): LocationAccessInput[] {
  const entries = new Map<string, boolean>();
  if (Array.isArray(body.locationAccess)) {
    for (const raw of body.locationAccess) {
      const record = (raw ?? {}) as Record<string, unknown>;
      const locationId = trimmed(record.locationId);
      if (!locationId) continue;
      entries.set(locationId, asBoolean(record.canWrite, false));
    }
  }
  if (Array.isArray(body.locationIds)) {
    for (const raw of body.locationIds) {
      const locationId = trimmed(raw);
      if (!locationId) continue;
      if (!entries.has(locationId)) {
        entries.set(locationId, asBoolean(body[`write:${locationId}`], false));
      }
    }
  }
  return Array.from(entries.entries()).map(([locationId, canWrite]) => ({
    locationId,
    canWrite,
  }));
}

function hasAdminOnlyPermission(permissions: string[]) {
  return permissions.some((permission) =>
    (ADMIN_ONLY_PERMISSIONS as readonly string[]).includes(permission),
  );
}

function parseRole(value: unknown, fallback: "ADMIN" | "WORKER" = "WORKER") {
  const raw = trimmed(value, fallback);
  return raw === "ADMIN" ? "ADMIN" : "WORKER";
}

export async function GET(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "USERS_MANAGE");
    const [users, locations] = await Promise.all([
      db.user.findMany({
        include: {
          permissions: true,
          locationAccess: true,
        },
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
      }),
      db.location.findMany({
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
        select: { id: true, name: true, isActive: true },
      }),
    ]);

    return apiJson({
      users: users.map((user) => ({
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt.toISOString(),
        lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
        permissions: user.permissions.map((entry) => entry.permission),
        locationAccess: user.locationAccess.map((entry) => ({
          locationId: entry.locationId,
          canWrite: entry.canWrite,
        })),
      })),
      locations,
      meta: {
        permissions: PERMISSION_OPTIONS,
        adminOnlyPermissions: ADMIN_ONLY_PERMISSIONS,
        groups: PERMISSION_GROUPS,
        workerDefaults: WORKER_DEFAULT_PERMISSIONS,
      },
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    const admin = await requireStaffPermission(request, "USERS_MANAGE");
    const body = await jsonBody(request);

    const name = trimmed(body.name);
    const username = trimmed(body.username).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const role = parseRole(body.role, "WORKER");

    if (name.length < 2) throw ApiError.badRequest("El nombre debe tener al menos 2 caracteres.");
    if (username.length < 3) throw ApiError.badRequest("El usuario debe tener al menos 3 caracteres.");
    if (password.length < 8) {
      throw ApiError.badRequest("La contraseña debe tener al menos 8 caracteres.");
    }

    const permissions = parsePermissions(body.permissions);
    if (role === "ADMIN" || hasAdminOnlyPermission(permissions)) {
      assertAdmin(admin);
    }

    const exists = await db.user.findUnique({ where: { username }, select: { id: true } });
    if (exists) throw ApiError.badRequest("Ya existe un usuario con ese nombre de usuario.");

    const locationAccess = parseLocationAccess(body);
    const passwordHash = await bcrypt.hash(password, 12);

    const created = await db.user.create({
      data: {
        name,
        username,
        passwordHash,
        role,
        permissions: { create: permissions.map((permission) => ({ permission })) },
      },
    });

    if (locationAccess.length > 0) {
      await db.locationAccess.createMany({
        data: locationAccess.map((entry) => ({
          userId: created.id,
          locationId: entry.locationId,
          canWrite: entry.canWrite,
        })),
        skipDuplicates: true,
      });
    }

    await db.auditLog.create({
      data: {
        userId: admin.id,
        action: "USER_CREATE",
        entity: "User",
        entityId: created.id,
        after: { username: created.username, role: created.role },
      },
    });

    return apiJson({ id: created.id, message: "Usuario creado." });
  });
}

export async function PATCH(request: Request) {
  return handleApi(async () => {
    const admin = await requireStaffPermission(request, "USERS_MANAGE");
    const body = await jsonBody(request);
    const id = trimmed(body.id);
    if (!id) throw ApiError.badRequest("Usuario inválido.");

    const target = await db.user.findUnique({ where: { id } });
    if (!target) throw ApiError.notFound("El usuario ya no existe.");

    const name = trimmed(body.name);
    const username = trimmed(body.username, target.username).toLowerCase();
    const role = parseRole(body.role, target.role);
    const isActive = asBoolean(body.isActive, target.isActive);
    const password = typeof body.password === "string" ? body.password : "";

    if (name.length < 2 || username.length < 3) {
      throw ApiError.badRequest("Revisa el nombre y el nombre de usuario.");
    }
    if (id === admin.id && (!isActive || role !== "ADMIN")) {
      throw ApiError.badRequest(
        "No puedes quitarte el rol de administrador ni desactivar tu cuenta.",
      );
    }

    const permissions = parsePermissions(body.permissions);
    if (
      role !== target.role ||
      target.role === "ADMIN" ||
      role === "ADMIN" ||
      hasAdminOnlyPermission(permissions)
    ) {
      assertAdmin(admin);
    }

    if (username !== target.username) {
      const taken = await db.user.findUnique({ where: { username }, select: { id: true } });
      if (taken) throw ApiError.badRequest("Ese nombre de usuario ya está en uso.");
    }

    const passwordChanged = password.length >= 8;
    await db.user.update({
      where: { id },
      data: {
        name,
        username,
        role,
        isActive,
        ...(passwordChanged ? { passwordHash: await bcrypt.hash(password, 12) } : {}),
      },
    });

    if (!isActive || passwordChanged) {
      await revokeMobileSessionsForUser(id);
    }

    await db.userPermission.deleteMany({ where: { userId: id } });
    if (permissions.length > 0) {
      await db.userPermission.createMany({
        data: permissions.map((permission) => ({ userId: id, permission })),
        skipDuplicates: true,
      });
    }

    const locationAccess = parseLocationAccess(body);
    await db.locationAccess.deleteMany({ where: { userId: id } });
    if (locationAccess.length > 0) {
      await db.locationAccess.createMany({
        data: locationAccess.map((entry) => ({
          userId: id,
          locationId: entry.locationId,
          canWrite: entry.canWrite,
        })),
        skipDuplicates: true,
      });
    }

    await db.auditLog.create({
      data: {
        userId: admin.id,
        action: "USER_UPDATE",
        entity: "User",
        entityId: id,
        after: { name, username, role, isActive, permissions },
      },
    });

    return apiJson({ message: "Usuario actualizado." });
  });
}

export async function DELETE(request: Request) {
  return handleApi(async () => {
    const admin = await requireStaffPermission(request, "USERS_MANAGE");
    const url = new URL(request.url);
    let id = (url.searchParams.get("id") ?? "").trim();
    if (!id) {
      const body = await request.json().catch(() => ({}));
      id = trimmed((body as Record<string, unknown> | null)?.id);
    }
    if (!id) throw ApiError.badRequest("Usuario inválido.");
    if (id === admin.id) throw ApiError.badRequest("No puedes desactivar tu propia cuenta.");

    const target = await db.user.findUnique({ where: { id }, select: { role: true } });
    if (!target) throw ApiError.notFound("El usuario ya no existe.");
    if (target.role === "ADMIN") assertAdmin(admin);

    await db.user.update({ where: { id }, data: { isActive: false } });
    await revokeMobileSessionsForUser(id);

    await db.auditLog.create({
      data: {
        userId: admin.id,
        action: "USER_DEACTIVATE",
        entity: "User",
        entityId: id,
      },
    });

    return apiJson({ message: "Usuario desactivado." });
  });
}
