import "server-only";
import { redirect } from "next/navigation";
import type { Permission, Role } from "@prisma/client";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import type { PermissionKey } from "@/lib/permissions";

export type CurrentUser = {
  id: string;
  username: string;
  name: string;
  role: Role;
  permissions: Permission[];
  locations: { id: string; name: string; canWrite: boolean }[];
};

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth();
  if (!session?.user?.id) return null;

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    include: {
      permissions: true,
      locationAccess: {
        include: { location: true },
      },
    },
  });

  if (!user || !user.isActive) return null;

  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    permissions: user.permissions.map((entry) => entry.permission),
    locations: user.locationAccess.map((entry) => ({
      id: entry.locationId,
      name: entry.location.name,
      canWrite: entry.canWrite,
    })),
  };
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export function can(user: Pick<CurrentUser, "role" | "permissions">, permission: PermissionKey) {
  if (user.role === "ADMIN") return true;
  return user.permissions.includes(permission as Permission);
}

export function isAdmin(user: Pick<CurrentUser, "role">) {
  return user.role === "ADMIN";
}

export function requireAdminRole(user: Pick<CurrentUser, "role">) {
  if (user.role !== "ADMIN") {
    throw new Error("Solo un administrador puede realizar esta acción.");
  }
}

export function canAny(user: Pick<CurrentUser, "role" | "permissions">, permissions: PermissionKey[]) {
  return permissions.some((permission) => can(user, permission));
}

export async function requirePermission(permission: PermissionKey) {
  const user = await requireUser();
  if (!can(user, permission)) {
    throw new Error("No tienes permiso para realizar esta acción.");
  }
  return user;
}

export function canWriteLocation(
  user: Pick<CurrentUser, "role" | "locations">,
  locationId: string,
) {
  if (user.role === "ADMIN") return true;
  return user.locations.some((location) => location.id === locationId && location.canWrite);
}

export function canReadLocation(
  user: Pick<CurrentUser, "role" | "locations">,
  locationId: string,
) {
  if (user.role === "ADMIN") return true;
  return user.locations.some((location) => location.id === locationId);
}
