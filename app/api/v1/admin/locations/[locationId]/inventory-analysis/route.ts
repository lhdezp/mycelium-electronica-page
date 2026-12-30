import { apiJson, handleApi } from "@/lib/api/v1/http";
import { getInventoryAnalysis } from "@/lib/reports/queries";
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
    const user = await requireStaffAnyPermission(request, ["INVENTORY_READ", "REPORTS_READ"]);
    const { locationId } = await params;
    await ensureLocationReadable(user, locationId);
    const daysBack = Math.max(1, Number(new URL(request.url).searchParams.get("daysBack") ?? 30) || 30);
    const analysis = await getInventoryAnalysis(locationId, daysBack);
    return apiJson({
      daysBack,
      items: analysis.map((item) => ({
        itemId: item.itemId,
        itemName: item.itemName,
        itemSku: item.itemSku,
        categoryName: item.categoryName ?? null,
        currentStock: item.currentStock,
        minStock: item.minStock,
        costPerUnit: item.costPerUnit.toNumber(),
        salePrice: item.salePrice.toNumber(),
        gainPerUnit: item.gainPerUnit.toNumber(),
        warehouseValue: item.warehouseValue.toNumber(),
        saleValue: item.saleValue.toNumber(),
        monthlySalesQty: item.monthlySalesQty,
        daysUntilOutOfStock: item.daysUntilOutOfStock,
        estimatedOutOfStockDate: item.estimatedOutOfStockDate.toISOString(),
        turnoverRate: item.turnoverRate,
        needsAttention: item.needsAttention,
      })),
    });
  });
}
