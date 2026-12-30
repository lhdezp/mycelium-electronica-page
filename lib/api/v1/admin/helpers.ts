import "server-only";
import { db } from "@/lib/db";
import { ApiError, readJsonBody } from "@/lib/api/v1/http";
import {
  can,
  canAny,
  canReadLocation,
  canWriteLocation,
  type CurrentUser,
} from "@/lib/auth/current-user";
import {
  requireMobileAuth,
  requireMobilePermission,
} from "@/lib/mobile-auth/sessions";
import type { PermissionKey } from "@/lib/permissions";
import { isCloudinaryConfigured, uploadImageBuffer } from "@/lib/cloudinary";

export async function requireStaff(request: Request): Promise<CurrentUser> {
  const { user } = await requireMobileAuth(request);
  return user;
}

export async function requireStaffPermission(
  request: Request,
  permission: PermissionKey,
): Promise<CurrentUser> {
  const user = await requireStaff(request);
  requireMobilePermission(user, permission);
  return user;
}

export async function requireStaffAnyPermission(
  request: Request,
  permissions: PermissionKey[],
): Promise<CurrentUser> {
  const user = await requireStaff(request);
  if (!canAny(user, permissions)) throw ApiError.forbidden();
  return user;
}

export function assertAdmin(user: CurrentUser, message = "Solo un administrador puede realizar esta acción.") {
  if (user.role !== "ADMIN") throw ApiError.forbidden(message);
}

export function assertCanWriteLocation(user: CurrentUser, locationId: string) {
  if (!canWriteLocation(user, locationId)) {
    throw ApiError.forbidden("No tienes permiso de escritura en esa sede.");
  }
}

export function assertCanReadLocation(user: CurrentUser, locationId: string) {
  if (!canReadLocation(user, locationId)) {
    throw ApiError.forbidden("Sin acceso a esa sede.");
  }
}

export function canPermission(user: CurrentUser, permission: PermissionKey) {
  return can(user, permission);
}

export async function jsonBody<T = Record<string, unknown>>(request: Request): Promise<T> {
  const body = await readJsonBody(request);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw ApiError.badRequest("El cuerpo de la solicitud debe ser un objeto JSON.");
  }
  return body as T;
}

export function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

export function trimmed(value: unknown, fallback = ""): string {
  return asString(value, fallback).trim();
}

export function asBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["on", "1", "true", "yes"].includes(normalized)) return true;
    if (["off", "0", "false", "no", ""].includes(normalized)) return false;
  }
  if (typeof value === "number") return value !== 0;
  return fallback;
}

export function asNumber(value: unknown, fallback = 0): number {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

export function asInt(value: unknown, fallback = 0): number {
  return Math.trunc(asNumber(value, fallback));
}

export function optionalInt(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

export function optionalString(value: unknown): string | null {
  const result = trimmed(value);
  return result || null;
}

export function dateOrNull(value: unknown): Date | null {
  const raw = trimmed(value);
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function locationScope(user: CurrentUser): string[] | null {
  if (user.role === "ADMIN") return null;
  return user.locations.map((entry) => entry.id);
}

export function accessibleLocationsWhere(user: CurrentUser) {
  if (user.role === "ADMIN") return { isActive: true } as const;
  return {
    isActive: true,
    userAccess: { some: { userId: user.id } },
  } as const;
}

export function toNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "object" && value !== null && "toNumber" in value) {
    return Number((value as { toNumber: () => number }).toNumber());
  }
  const numeric = Number(String(value));
  return Number.isFinite(numeric) ? numeric : 0;
}

export type UploadPurpose =
  | "catalog"
  | "announcement"
  | "logo"
  | "logoPng"
  | "reference"
  | "import";

const IMAGE_MAX_BYTES = 3.5 * 1024 * 1024;
const LOGO_MAX_BYTES = 2 * 1024 * 1024;

const PURPOSE_FOLDERS: Record<Exclude<UploadPurpose, "import">, string> = {
  catalog: "mycelium/catalogo",
  announcement: "mycelium/anuncios",
  logo: "mycelium/brand",
  logoPng: "mycelium/brand",
  reference: "mycelium/references",
};

export type UploadedFile = {
  buffer: Buffer;
  name: string;
  mime: string;
  size: number;
};

async function fileToUpload(candidate: File): Promise<UploadedFile> {
  const buffer = Buffer.from(await candidate.arrayBuffer());
  return {
    buffer,
    name: candidate.name || "archivo",
    mime: candidate.type || "application/octet-stream",
    size: candidate.size,
  };
}

export type MixedRequest = {
  body: Record<string, unknown>;
  files: Record<string, UploadedFile>;
};

/** Accepts either a JSON object or a multipart form with any file fields. */
export async function readMixedRequest(request: Request): Promise<MixedRequest> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const body: Record<string, unknown> = {};
    const files: Record<string, UploadedFile> = {};
    for (const [key, value] of form.entries()) {
      if (typeof value === "string") {
        body[key] = value;
      } else if (value instanceof File && value.size > 0) {
        files[key] = await fileToUpload(value);
      }
    }
    return { body, files };
  }

  const raw = await jsonBody<Record<string, unknown>>(request);
  const body: Record<string, unknown> = { ...raw };
  const files: Record<string, UploadedFile> = {};
  const fileKeys = ["file", "imageFile", "reference", "logoFile", "logoPngFile", "excelFile"];
  const metaMap =
    raw.fileMeta && typeof raw.fileMeta === "object" && !Array.isArray(raw.fileMeta)
      ? (raw.fileMeta as Record<string, unknown>)
      : {};
  for (const key of fileKeys) {
    const value = raw[key];
    if (typeof value === "string" && value.trim()) {
      const match = /^data:([^;]+);base64,([\s\S]*)$/.exec(value);
      const payload = match ? match[2] : value;
      const buffer = Buffer.from(payload, "base64");
      const keyMetaRaw = metaMap[key];
      const keyMeta =
        keyMetaRaw && typeof keyMetaRaw === "object" && !Array.isArray(keyMetaRaw)
          ? (keyMetaRaw as Record<string, unknown>)
          : {};
      files[key] = {
        buffer,
        name: trimmed(keyMeta.name ?? keyMeta.fileName ?? raw.fileName ?? raw.name, "archivo"),
        mime: trimmed(
          keyMeta.mimeType ?? keyMeta.type ?? raw.mimeType ?? raw.type,
          match?.[1] ?? "application/octet-stream",
        ),
        size: buffer.byteLength,
      };
    }
  }
  const base64 = trimmed(raw.fileBase64 ?? raw.base64);
  if (base64 && !files.file) {
    const match = /^data:([^;]+);base64,([\s\S]*)$/.exec(base64);
    const payload = match ? match[2] : base64;
    const buffer = Buffer.from(payload, "base64");
    files.file = {
      buffer,
      name: trimmed(raw.fileName ?? raw.name, "archivo"),
      mime: trimmed(raw.mimeType ?? raw.type, match?.[1] ?? "application/octet-stream"),
      size: buffer.byteLength,
    };
  }
  return { body, files };
}

/** Reads the primary uploaded file from a multipart request or JSON base64. */
export async function readUpload(request: Request): Promise<{
  file: UploadedFile | null;
  fields: Record<string, string>;
}> {
  const { body, files } = await readMixedRequest(request);
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(body)) {
    fields[key] = asString(value);
  }
  const file =
    files.file ??
    files.imageFile ??
    files.reference ??
    files.logoFile ??
    files.excelFile ??
    null;
  return { file, fields };
}

export function assertImageUpload(file: UploadedFile, purpose: UploadPurpose) {
  const isLogo = purpose === "logo" || purpose === "logoPng";
  const allowedMimes = isLogo
    ? purpose === "logo"
      ? ["image/svg+xml", "image/png", "image/webp"]
      : ["image/png", "image/webp"]
    : ["image/"];
  if (isLogo) {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const allowedExt = purpose === "logo" ? ["svg", "png", "webp"] : ["png", "webp"];
    if (!allowedMimes.includes(file.mime) && !allowedExt.includes(ext)) {
      throw new ApiError(
        415,
        "bad_request",
        `${purpose === "logo" ? "Logo de la web" : "Logo para iconos y redes"}: formato no permitido (usa ${allowedExt
          .map((item) => item.toUpperCase())
          .join(" o ")}).`,
      );
    }
  } else if (!allowedMimes.some((prefix) => file.mime.startsWith(prefix))) {
    throw new ApiError(415, "bad_request", "El archivo debe ser una imagen.");
  }
  const max = isLogo ? LOGO_MAX_BYTES : IMAGE_MAX_BYTES;
  if (file.size > max) {
    throw new ApiError(
      413,
      "bad_request",
      isLogo ? "El archivo supera los 2 MB." : "La imagen supera los 3.5 MB.",
    );
  }
}

export async function uploadImageFile(
  file: UploadedFile,
  purpose: Exclude<UploadPurpose, "import">,
): Promise<{ url: string; publicId: string }> {
  if (!isCloudinaryConfigured()) {
    throw new ApiError(
      503,
      "service_unavailable",
      "Cloudinary no está configurado. No se puede guardar la imagen.",
    );
  }
  assertImageUpload(file, purpose);
  return uploadImageBuffer(file.buffer, PURPOSE_FOLDERS[purpose]);
}

export async function uploadIfPresent(
  file: UploadedFile | null,
  purpose: Exclude<UploadPurpose, "import">,
): Promise<{ url: string; publicId: string } | null> {
  if (!file) return null;
  return uploadImageFile(file, purpose);
}

export async function ensureLocationReadable(user: CurrentUser, locationId: string) {
  const location = await db.location.findUnique({ where: { id: locationId }, select: { id: true } });
  if (!location) throw ApiError.notFound("La sede no existe.");
  assertCanReadLocation(user, locationId);
  return location;
}

const BASE_BINARY_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

/** Returns a binary download (PDF/XLSX) keeping the v1 no-store headers. */
export function binaryResponse(
  buffer: Buffer | Uint8Array,
  options: { filename: string; contentType: string },
): Response {
  const bytes = buffer instanceof Buffer ? new Uint8Array(buffer) : buffer;
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  return new Response(body, {
    status: 200,
    headers: {
      ...BASE_BINARY_HEADERS,
      "Content-Type": options.contentType,
      "Content-Disposition": `attachment; filename="${options.filename}"`,
    },
  });
}

export const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
