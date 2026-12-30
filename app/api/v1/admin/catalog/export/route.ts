import { handleApi } from "@/lib/api/v1/http";
import { catalogWorkbook } from "@/lib/xlsx";
import { slugify } from "@/lib/utils";
import { getSettings } from "@/lib/settings";
import {
  XLSX_CONTENT_TYPE,
  binaryResponse,
  requireStaffPermission,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  return handleApi(async () => {
    const user = await requireStaffPermission(request, "CATALOG_READ");
    const settings = await getSettings();
    const buffer = await catalogWorkbook(user.name);
    const filename = `catalogo-${slugify(settings.businessName)}-${new Date()
      .toISOString()
      .slice(0, 10)}.xlsx`;
    return binaryResponse(buffer, {
      filename,
      contentType: XLSX_CONTENT_TYPE,
    });
  });
}
