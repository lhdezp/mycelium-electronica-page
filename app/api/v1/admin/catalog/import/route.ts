import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { importCatalogWorkbook } from "@/lib/xlsx";
import { readUpload, requireStaffPermission } from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_IMPORT_BYTES = 4 * 1024 * 1024;

export async function POST(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "CATALOG_WRITE");
    const { file } = await readUpload(request);
    if (!file) throw ApiError.badRequest("Adjunta un archivo XLSX.");
    if (file.size > MAX_IMPORT_BYTES) {
      throw new ApiError(413, "bad_request", "El archivo supera los 4 MB.");
    }

    try {
      const arrayBuffer = file.buffer.buffer.slice(
        file.buffer.byteOffset,
        file.buffer.byteOffset + file.buffer.byteLength,
      ) as ArrayBuffer;
      const summary = await importCatalogWorkbook(arrayBuffer);
      return apiJson({
        ...summary,
        message: `Catálogo importado: ${summary.created} creados, ${summary.updated} actualizados, ${summary.skipped} omitidos.`,
      });
    } catch (error) {
      throw ApiError.badRequest(
        error instanceof Error
          ? error.message
          : "No pudimos leer el archivo. Verifica que sea un XLSX válido.",
      );
    }
  });
}
