import { revalidatePath } from "next/cache";
import { getCurrentUser, can } from "@/lib/auth-helpers";
import { importCatalogWorkbook } from "@/lib/xlsx";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "No autorizado." }, { status: 401 });
  if (!can(user, "CATALOG_WRITE")) {
    return Response.json({ error: "Sin permiso para importar catálogo." }, { status: 403 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Adjuntá un archivo XLSX." }, { status: 400 });
  }
  if (file.size > 8 * 1024 * 1024) {
    return Response.json({ error: "El archivo supera los 8 MB." }, { status: 413 });
  }

  try {
    const summary = await importCatalogWorkbook(await file.arrayBuffer());
    revalidatePath("/admin/catalogo");
    revalidatePath("/");
    return Response.json(summary);
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No pudimos leer el archivo. Verificá que sea un XLSX válido.",
      },
      { status: 400 },
    );
  }
}
