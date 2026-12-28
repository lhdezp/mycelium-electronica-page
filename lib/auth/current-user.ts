import "server-only";
import type { Permission, Prisma, Role } from "@prisma/client";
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

type UserWithAccess = Prisma.UserGetPayload<{
  include: {
    permissions: true;
    locationAccess: { include: { location: true } };
  };
}>;

export function toCurrentUser(user: UserWithAccess): CurrentUser {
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

/** Loads an active user with permissions and locations from the database. */
export async function loadCurrentUserById(id: string): Promise<CurrentUser | null> {
  const user = await db.user.findUnique({
    where: { id },
    include: {
      permissions: true,
      locationAccess: { include: { location: true } },
    },
  });

  if (!user || !user.isActive) return null;

  return toCurrentUser(user);
}

export function can(user: Pick<CurrentUser, "role" | "permissions">, permission: PermissionKey) {
  if (user.role === "ADMIN") return true;
  return user.permissions.includes(permission as Permission);
}

export function isAdmin(user: Pick<CurrentUser, "role">) {
  return user.role === "ADMIN";
}

export function canAny(user: Pick<CurrentUser, "role" | "permissions">, permissions: PermissionKey[]) {
  return permissions.some((permission) => can(user, permission));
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
