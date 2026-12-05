export const PERMISSION_OPTIONS = [
  { key: "CATALOG_READ", label: "Ver catálogo", group: "Catálogo" },
  { key: "CATALOG_WRITE", label: "Crear y editar catálogo", group: "Catálogo" },
  { key: "SALES_READ", label: "Ver ventas", group: "Ventas" },
  { key: "SALES_WRITE", label: "Registrar ventas", group: "Ventas" },
  { key: "INVENTORY_READ", label: "Ver inventario", group: "Inventario" },
  { key: "INVENTORY_WRITE", label: "Ajustar inventario", group: "Inventario" },
  { key: "REPORTS_READ", label: "Ver reportes", group: "Reportes" },
  { key: "AI_USE", label: "Usar agente administrativo", group: "IA" },
  { key: "IMAGES_GENERATE", label: "Generar imágenes", group: "IA" },
  { key: "SOCIAL_GENERATE", label: "Generar publicaciones", group: "IA" },
  { key: "USERS_MANAGE", label: "Gestionar usuarios", group: "Administración" },
  { key: "LOCATIONS_MANAGE", label: "Gestionar sedes", group: "Administración" },
  { key: "SETTINGS_MANAGE", label: "Gestionar ajustes", group: "Administración" },
  { key: "AI_CONFIG_MANAGE", label: "Configurar claves de IA", group: "Administración" },
] as const;

export type PermissionKey = (typeof PERMISSION_OPTIONS)[number]["key"];

export const WORKER_DEFAULT_PERMISSIONS: PermissionKey[] = [
  "CATALOG_READ",
  "SALES_READ",
  "SALES_WRITE",
  "INVENTORY_READ",
  "INVENTORY_WRITE",
  "REPORTS_READ",
  "AI_USE",
];

export const ADMIN_ONLY_PERMISSIONS: PermissionKey[] = [
  "USERS_MANAGE",
  "LOCATIONS_MANAGE",
  "SETTINGS_MANAGE",
  "AI_CONFIG_MANAGE",
];

export const PERMISSION_GROUPS = Array.from(
  new Set(PERMISSION_OPTIONS.map((option) => option.group)),
);

export function permissionLabel(key: string) {
  return PERMISSION_OPTIONS.find((option) => option.key === key)?.label ?? key;
}
