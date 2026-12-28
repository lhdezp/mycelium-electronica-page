import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { can, loadCurrentUserById, type CurrentUser } from "@/lib/auth/current-user";
import type { PermissionKey } from "@/lib/permissions";

export type { CurrentUser } from "@/lib/auth/current-user";
export {
  can,
  canAny,
  canReadLocation,
  canWriteLocation,
  isAdmin,
} from "@/lib/auth/current-user";

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  return loadCurrentUserById(session.user.id);
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export function requireAdminRole(user: Pick<CurrentUser, "role">) {
  if (user.role !== "ADMIN") {
    throw new Error("Solo un administrador puede realizar esta acción.");
  }
}

export async function requirePermission(permission: PermissionKey) {
  const user = await requireUser();
  if (!can(user, permission)) {
    throw new Error("No tienes permiso para realizar esta acción.");
  }
  return user;
}
