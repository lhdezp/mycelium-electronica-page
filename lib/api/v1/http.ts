import { NextResponse } from "next/server";
import { ZodError } from "zod";

export type ApiErrorCode =
  | "bad_request"
  | "validation_error"
  | "invalid_credentials"
  | "invalid_refresh_token"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "service_unavailable"
  | "internal_error";

export type ApiErrorBody = {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: unknown;
  };
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details?: unknown;

  constructor(status: number, code: ApiErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message: string, details?: unknown) {
    return new ApiError(400, "bad_request", message, details);
  }

  static unauthorized(message = "Tu sesión expiró o no es válida. Inicia sesión nuevamente.") {
    return new ApiError(401, "unauthorized", message);
  }

  static forbidden(message = "No tienes permiso para realizar esta acción.") {
    return new ApiError(403, "forbidden", message);
  }

  static notFound(message = "El recurso solicitado no existe.") {
    return new ApiError(404, "not_found", message);
  }

  static rateLimited(message: string) {
    return new ApiError(429, "rate_limited", message);
  }

  static serviceUnavailable(message: string) {
    return new ApiError(503, "service_unavailable", message);
  }
}

const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

export function apiJson<T>(
  data: T,
  init: { status?: number; headers?: HeadersInit } = {},
): NextResponse {
  return NextResponse.json(
    { data },
    { status: init.status ?? 200, headers: { ...BASE_HEADERS, ...init.headers } },
  );
}

export function apiErrorResponse(error: ApiError): NextResponse<ApiErrorBody> {
  const body: ApiErrorBody = {
    error: {
      code: error.code,
      message: error.message,
      ...(error.details !== undefined ? { details: error.details } : {}),
    },
  };
  return NextResponse.json(body, {
    status: error.status,
    headers: BASE_HEADERS,
  });
}

/**
 * Wraps a route handler so every failure leaves through the same JSON shape:
 * `{ error: { code, message, details? } }`.
 */
export async function handleApi(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof ApiError) return apiErrorResponse(error);
    if (error instanceof ZodError) {
      return apiErrorResponse(
        new ApiError(
          400,
          "validation_error",
          "Los datos enviados no son válidos.",
          error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        ),
      );
    }
    console.error("[api/v1] Unhandled error", error);
    return apiErrorResponse(
      new ApiError(500, "internal_error", "Ocurrió un error inesperado. Intenta nuevamente."),
    );
  }
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw ApiError.badRequest("El cuerpo de la solicitud no es JSON válido.");
  }
}
