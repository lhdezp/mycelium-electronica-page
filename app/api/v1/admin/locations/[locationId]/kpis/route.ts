import { apiJson, handleApi } from "@/lib/api/v1/http";
import { getLocationKpis } from "@/lib/reports/queries";
import {
  ensureLocationReadable,
  requireStaffAnyPermission,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ locationId: string }> },
) {
  return handleApi(async () => {
    const user = await requireStaffAnyPermission(request, ["REPORTS_READ", "SALES_READ"]);
    const { locationId } = await params;
    await ensureLocationReadable(user, locationId);
    const kpis = await getLocationKpis(locationId);
    return apiJson({
      salesToday: kpis.salesToday.toNumber(),
      salesThisMonth: kpis.salesThisMonth.toNumber(),
      averageTicket: kpis.averageTicket.toNumber(),
      profitThisMonth: kpis.profitThisMonth.toNumber(),
      profitMarginThisMonth: kpis.profitMarginThisMonth,
    });
  });
}
