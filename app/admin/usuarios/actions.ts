"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requirePermission, requireAdminRole } from "@/lib/auth-helpers";
import { ADMIN_ONLY_PERMISSIONS } from "@/lib/permissions";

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

export async function createUserAction(formData: FormData) {
  const admin = await requirePermission("USERS_MANAGE");

  const name = String(formData.get("name") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "WORKER") as "ADMIN" | "WORKER";

  if (name.length < 2 || username.length < 3 || password.length < 8) return;

  const permissions = parsePermissions(formData);
  if (role === "ADMIN" || hasAdminOnlyPermission(permissions)) {
    requireAdminRole(admin);
  }

  const exists = await db.user.findUnique({ where: { username } });
  if (exists) return;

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
}

export async function updateUserAction(formData: FormData) {
  const admin = await requirePermission("USERS_MANAGE");

  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const target = await db.user.findUnique({ where: { id } });
  if (!target) return;

  const name = String(formData.get("name") ?? "").trim();
  const username = String(formData.get("username") ?? target.username)
    .trim()
    .toLowerCase();
  const role = String(formData.get("role") ?? target.role) as "ADMIN" | "WORKER";
  const isActive = formData.get("isActive") === "on";
  const password = String(formData.get("password") ?? "");

  if (name.length < 2 || username.length < 3) return;
  if (id === admin.id && (!isActive || role !== "ADMIN")) return;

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
    if (taken) return;
  }

  await db.user.update({
    where: { id },
    data: {
      name,
      username,
      role,
      isActive,
      ...(password.length >= 8 ? { passwordHash: await bcrypt.hash(password, 12) } : {}),
    },
  });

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
}

export async function deleteUserAction(formData: FormData) {
  const admin = await requirePermission("USERS_MANAGE");
  const id = String(formData.get("id") ?? "");
  if (!id || id === admin.id) return;

  const target = await db.user.findUnique({ where: { id }, select: { role: true } });
  if (!target) return;
  if (target.role === "ADMIN") requireAdminRole(admin);

  await db.user.update({ where: { id }, data: { isActive: false } });

  await db.auditLog.create({
    data: {
      userId: admin.id,
      action: "USER_DEACTIVATE",
      entity: "User",
      entityId: id,
    },
  });

  revalidatePath("/admin/usuarios");
}
