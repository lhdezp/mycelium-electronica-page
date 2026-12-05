import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/admin/shared";
import { ItemForm } from "@/app/admin/catalogo/item-form";

export const dynamic = "force-dynamic";

export default async function NewItemPage() {
  await requirePermission("CATALOG_WRITE");
  const categories = await db.category.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true },
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Nuevo ítem"
        description="Agregá un producto o servicio al catálogo público."
      />
      <ItemForm categories={categories} />
    </div>
  );
}
