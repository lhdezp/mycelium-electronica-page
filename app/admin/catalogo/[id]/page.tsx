import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/admin/shared";
import { ItemForm } from "@/app/admin/catalogo/item-form";

export const dynamic = "force-dynamic";

export default async function EditItemPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("CATALOG_READ");
  const { id } = await params;

  const [item, categories, suppliers] = await Promise.all([
    db.catalogItem.findUnique({
      where: { id },
      include: { images: { orderBy: { sortOrder: "asc" }, take: 1 } },
    }),
    db.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true },
    }),
    db.supplier.findMany({
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      select: { id: true, name: true, isActive: true },
    }),
  ]);

  if (!item) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={`${can(user, "CATALOG_WRITE") ? "Editar" : "Ver"}: ${item.name}`}
        description={`SKU ${item.sku}`}
      />
      <ItemForm
        readOnly={!can(user, "CATALOG_WRITE")}
        categories={categories}
        suppliers={suppliers}
        item={{
          id: item.id,
          kind: item.kind,
          name: item.name,
          sku: item.sku,
          categoryId: item.categoryId ?? "",
          supplierId: item.supplierId,
          description: item.description,
          price: Number(item.price),
          cost: Number(item.cost),
          durationMinutes: item.durationMinutes,
          warrantyDays: item.warrantyDays,
          isActive: item.isActive,
          isFeatured: item.isFeatured,
          imageUrl: item.images[0]?.url ?? null,
        }}
      />
    </div>
  );
}
