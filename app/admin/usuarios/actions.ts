"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requirePermission, requireAdminRole } from "@/lib/auth-helpers";
import { ADMIN_ONLY_PERMISSIONS } from "@/lib/permissions";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { revokeMobileSessionsForUser } from "@/lib/mobile-auth/sessions";

const PERMISSIONS = [
  "CATALOG_READ",
  "CATALOG_WRITE",
  "SALES_READ",
  "SALES_WRITE",
  "INVENTORY_READ",
  "INVENTORY_WRITE",
  "REPORTS_READ",
  "AI_USE",
  "IMAGES_GENERATE",
  "SOCIAL_GENERATE",
  "USERS_MANAGE",
  "LOCATIONS_MANAGE",
  "SETTINGS_MANAGE",
  "AI_CONFIG_MANAGE",
] as const;

type PermissionValue = (typeof PERMISSIONS)[number];

function parsePermissions(formData: FormData): PermissionValue[] {
  const values = formData.getAll("permissions").map(String);
  return PERMISSIONS.filter((permission) => values.includes(permission));
}

function hasAdminOnlyPermission(permissions: PermissionValue[]) {
  return permissions.some((permission) =>
    (ADMIN_ONLY_PERMISSIONS as readonly string[]).includes(permission),
  );
}

export async function createUserAction(formData: FormData): Promise<ActionResult> {
  const admin = await requirePermission("USERS_MANAGE");

  const name = String(formData.get("name") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "WORKER") as "ADMIN" | "WORKER";

  if (name.length < 2) return fail("El nombre debe tener al menos 2 caracteres.");
  if (username.length < 3) return fail("El usuario debe tener al menos 3 caracteres.");
  if (password.length < 8) return fail("La contraseña debe tener al menos 8 caracteres.");

  const permissions = parsePermissions(formData);
  if (role === "ADMIN" || hasAdminOnlyPermission(permissions)) {
    requireAdminRole(admin);
  }

  const exists = await db.user.findUnique({ where: { username } });
  if (exists) return fail("Ya existe un usuario con ese nombre de usuario.");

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

  const locationIds = formData.getAll("locationIds").map(String).filter(Boolean);
  if (locationIds.length > 0) {
    await db.locationAccess.createMany({
      data: locationIds.map((locationId) => ({
        userId: created.id,
        locationId,
        canWrite: formData.get(`write:${locationId}`) === "on",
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

  revalidatePath("/admin/usuarios");
  return ok("Usuario creado.");
}

export async function updateUserAction(formData: FormData): Promise<ActionResult> {
  const admin = await requirePermission("USERS_MANAGE");

  const id = String(formData.get("id") ?? "");
  if (!id) return fail("Usuario inválido.");

  const target = await db.user.findUnique({ where: { id } });
  if (!target) return fail("El usuario ya no existe.");

  const name = String(formData.get("name") ?? "").trim();
  const username = String(formData.get("username") ?? target.username)
    .trim()
    .toLowerCase();
  const role = String(formData.get("role") ?? target.role) as "ADMIN" | "WORKER";
  const isActive = formData.get("isActive") === "on";
  const password = String(formData.get("password") ?? "");

  if (name.length < 2 || username.length < 3) {
    return fail("Revisa el nombre y el nombre de usuario.");
  }
  if (id === admin.id && (!isActive || role !== "ADMIN")) {
    return fail("No puedes quitarte el rol de administrador ni desactivar tu cuenta.");
  }

  const permissions = parsePermissions(formData);
  if (
    role !== target.role ||
    target.role === "ADMIN" ||
    role === "ADMIN" ||
    hasAdminOnlyPermission(permissions)
  ) {
    requireAdminRole(admin);
  }

  if (username !== target.username) {
    const taken = await db.user.findUnique({ where: { username } });
    if (taken) return fail("Ese nombre de usuario ya está en uso.");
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

  // Deactivating a user or changing their password immediately invalidates
  // every mobile session (refresh tokens and their access tokens).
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

  const locationIds = formData.getAll("locationIds").map(String).filter(Boolean);
  await db.locationAccess.deleteMany({ where: { userId: id } });
  if (locationIds.length > 0) {
    await db.locationAccess.createMany({
      data: locationIds.map((locationId) => ({
        userId: id,
        locationId,
        canWrite: formData.get(`write:${locationId}`) === "on",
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

  revalidatePath("/admin/usuarios");
  return ok("Usuario actualizado.");
}

export async function deleteUserAction(formData: FormData): Promise<ActionResult> {
  const admin = await requirePermission("USERS_MANAGE");
  const id = String(formData.get("id") ?? "");
  if (!id) return fail("Usuario inválido.");
  if (id === admin.id) return fail("No puedes desactivar tu propia cuenta.");

  const target = await db.user.findUnique({ where: { id }, select: { role: true } });
  if (!target) return fail("El usuario ya no existe.");
  if (target.role === "ADMIN") requireAdminRole(admin);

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

  revalidatePath("/admin/usuarios");
  return ok("Usuario desactivado.");
}
