import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { PERMISSION_GROUPS, PERMISSION_OPTIONS, ADMIN_ONLY_PERMISSIONS } from "@/lib/permissions";
import {
  createUserAction,
  updateUserAction,
  deleteUserAction,
} from "@/app/admin/usuarios/actions";

export const dynamic = "force-dynamic";

function PermissionMatrix({
  selected,
  prefix,
  isAdmin = false,
}: {
  selected?: string[];
  prefix?: string;
  isAdmin?: boolean;
}) {
  const options = isAdmin
    ? PERMISSION_OPTIONS
    : PERMISSION_OPTIONS.filter(
        (option) => !(ADMIN_ONLY_PERMISSIONS as readonly string[]).includes(option.key),
      );

  return (
    <div className="space-y-3">
      {PERMISSION_GROUPS.map((group) => (
        <div key={group}>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
            {group}
          </p>
          <div className="mt-1 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {options.filter((option) => option.group === group).map((option) => (
              <label
                key={`${prefix ?? ""}${option.key}`}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  name="permissions"
                  value={option.key}
                  defaultChecked={selected?.includes(option.key)}
                  className="h-3.5 w-3.5"
                />
                {option.label}
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function LocationAccess({
  locations,
  selected,
}: {
  locations: { id: string; name: string }[];
  selected?: { id: string; canWrite: boolean }[];
}) {
  return (
    <div className="grid gap-1 sm:grid-cols-2">
      {locations.map((location) => {
        const access = selected?.find((entry) => entry.id === location.id);
        return (
          <div
            key={location.id}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
          >
            <label className="flex items-center gap-2 font-semibold text-slate-700">
              <input
                type="checkbox"
                name="locationIds"
                value={location.id}
                defaultChecked={Boolean(access)}
                className="h-3.5 w-3.5"
              />
              {location.name}
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <input
                type="checkbox"
                name={`write:${location.id}`}
                defaultChecked={access?.canWrite ?? false}
                className="h-3 w-3"
              />
              puede escribir
            </label>
          </div>
        );
      })}
    </div>
  );
}

export default async function UsersPage() {
  const currentUser = await requirePermission("USERS_MANAGE");
  const isAdmin = currentUser.role === "ADMIN";

  const [users, locations] = await Promise.all([
    db.user.findMany({
      include: {
        permissions: true,
        locationAccess: { include: { location: true } },
      },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    }),
    db.location.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usuarios y permisos"
        description="Crea usuarios y asigna permisos por módulo y acceso por sede. Los administradores tienen acceso total."
      />

      <details className="rounded-2xl border border-slate-200 bg-white">
        <summary className="cursor-pointer px-5 py-4 text-sm font-extrabold text-brand-navy">
          Crear usuario
        </summary>
        <ActionForm
          action={createUserAction}
          successMessage="Usuario creado."
          resetOnSuccess
          className="space-y-4 border-t border-slate-100 p-5"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label htmlFor="new-name">Nombre</Label>
              <Input id="new-name" name="name" required />
            </div>
            <div>
              <Label htmlFor="new-username">Usuario</Label>
              <Input
                id="new-username"
                name="username"
                type="text"
                autoComplete="username"
                minLength={3}
                required
              />
            </div>
            <div>
              <Label htmlFor="new-password">Contraseña</Label>
              <Input id="new-password" name="password" type="password" minLength={8} required />
            </div>
            <div>
              <Label htmlFor="new-role">Rol</Label>
              {isAdmin ? (
                <select
                  id="new-role"
                  name="role"
                  className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                  defaultValue="WORKER"
                >
                  <option value="WORKER">Trabajador</option>
                  <option value="ADMIN">Administrador</option>
                </select>
              ) : (
                <>
                  <input type="hidden" name="role" value="WORKER" />
                  <p className="flex h-11 items-center rounded-xl border border-slate-200 px-3 text-sm text-slate-500">
                    Trabajador
                  </p>
                </>
              )}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
              Permisos
            </p>
            <PermissionMatrix isAdmin={isAdmin} />
          </div>

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
              Acceso a sedes
            </p>
            <LocationAccess locations={locations} />
          </div>

          <SubmitButton pendingLabel="Creando…">Crear usuario</SubmitButton>
        </ActionForm>
      </details>

      <div className="space-y-4">
        {users.map((user) => (
          <div key={user.id} className="rounded-2xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-extrabold text-brand-navy">{user.name}</p>
                  <Badge tone={user.role === "ADMIN" ? "navy" : "blue"}>
                    {user.role === "ADMIN" ? "Administrador" : "Trabajador"}
                  </Badge>
                  <Badge tone={user.isActive ? "green" : "red"}>
                    {user.isActive ? "Activo" : "Inactivo"}
                  </Badge>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  @{user.username} · {user.permissions.length} permisos ·{" "}
                  {user.locationAccess.length} sedes
                </p>
              </div>
              {isAdmin || user.role !== "ADMIN" ? (
              <details>
                <summary className="cursor-pointer text-xs font-bold text-brand-blue">
                  Editar
                </summary>
                <div className="mt-4 w-full min-w-0 rounded-xl border border-slate-200 p-4 sm:min-w-[280px] lg:min-w-[720px]">
                  <ActionForm
                    action={updateUserAction}
                    successMessage="Usuario actualizado."
                    className="space-y-4"
                  >
                    <input type="hidden" name="id" value={user.id} />
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <Label>Nombre</Label>
                        <Input name="name" defaultValue={user.name} required />
                      </div>
                      <div>
                        <Label>Usuario</Label>
                        <Input
                          name="username"
                          defaultValue={user.username}
                          minLength={3}
                          required
                        />
                      </div>
                      <div>
                        <Label>Rol</Label>
                        {isAdmin ? (
                          <select
                            name="role"
                            defaultValue={user.role}
                            className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                          >
                            <option value="WORKER">Trabajador</option>
                            <option value="ADMIN">Administrador</option>
                          </select>
                        ) : (
                          <>
                            <input type="hidden" name="role" value={user.role} />
                            <p className="flex h-11 items-center rounded-xl border border-slate-200 px-3 text-sm text-slate-500">
                              {user.role === "ADMIN" ? "Administrador" : "Trabajador"}
                            </p>
                          </>
                        )}
                      </div>
                      <div>
                        <Label>Nueva contraseña</Label>
                        <Input
                          name="password"
                          type="password"
                          minLength={8}
                          placeholder="Dejar vacío para no cambiar"
                        />
                      </div>
                      <label className="flex items-end gap-2 pb-3 text-xs font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          name="isActive"
                          defaultChecked={user.isActive}
                          className="h-4 w-4"
                        />
                        Activo
                      </label>
                    </div>

                    <PermissionMatrix
                      selected={user.permissions.map((entry) => entry.permission)}
                      prefix={`u-${user.id}-`}
                      isAdmin={isAdmin}
                    />

                    <LocationAccess
                      locations={locations}
                      selected={user.locationAccess.map((entry) => ({
                        id: entry.locationId,
                        canWrite: entry.canWrite,
                      }))}
                    />

                    <div className="flex gap-2">
                      <SubmitButton size="sm" pendingLabel="Guardando…">
                        Guardar cambios
                      </SubmitButton>
                    </div>
                  </ActionForm>

                  <ActionForm action={deleteUserAction} successMessage="Usuario desactivado.">
                    <input type="hidden" name="id" value={user.id} />
                    <ConfirmSubmit
                      confirmMessage={`¿Desactivar la cuenta de ${user.name}? El historial se conserva y puedes reactivarla más tarde.`}
                      pendingLabel="Desactivando…"
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50"
                    >
                      Desactivar
                    </ConfirmSubmit>
                  </ActionForm>
                </div>
              </details>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-1.5 px-5 py-3">
              {user.role === "ADMIN" ? (
                <Badge tone="navy">Acceso total</Badge>
              ) : user.permissions.length === 0 ? (
                <span className="text-xs text-slate-400">Sin permisos asignados</span>
              ) : (
                user.permissions.map((entry) => (
                  <Badge key={entry.id} tone="slate">
                    {entry.permission}
                  </Badge>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
