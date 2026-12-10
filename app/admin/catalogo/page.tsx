import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { db } from "@/lib/db";
import { requirePermission, can } from "@/lib/auth-helpers";
import { formatMoney } from "@/lib/money";
import { PageHeader, EmptyState } from "@/components/admin/shared";
import { Badge } from "@/components/ui/badge";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { ActionForm } from "@/components/forms/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { FlashToast } from "@/components/admin/flash-toast";
import { deleteItemAction, toggleItemAction } from "@/app/admin/catalogo/actions";

export const dynamic = "force-dynamic";

export default async function CatalogAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; kind?: string; ok?: string }>;
}) {
  const user = await requirePermission("CATALOG_READ");
  const { q, kind, ok } = await searchParams;
  const query = (q ?? "").trim();

  const items = await db.catalogItem.findMany({
    where: {
      ...(kind === "PRODUCT" || kind === "SERVICE" ? { kind } : {}),
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: "insensitive" } },
              { sku: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      category: true,
      images: { orderBy: { sortOrder: "asc" }, take: 1 },
      inventory: true,
    },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

  // Deleting an item also deletes every sale that includes it, so the
  // confirmation must state how many sales are about to disappear.
  const saleLines = items.length
    ? await db.saleItem.findMany({
        where: { itemId: { in: items.map((item) => item.id) } },
        select: { itemId: true, saleId: true },
      })
    : [];

  const salesByItem = new Map<string, Set<string>>();
  for (const line of saleLines) {
    if (!line.itemId) continue;
    const sales = salesByItem.get(line.itemId) ?? new Set<string>();
    sales.add(line.saleId);
    salesByItem.set(line.itemId, sales);
  }

  const canWrite = can(user, "CATALOG_WRITE");

  return (
    <div className="space-y-6">
      {ok === "1" ? <FlashToast message="Ítem guardado." /> : null}
      <PageHeader
        title="Catálogo"
        description="Productos y servicios que se muestran en la web. Los precios son finales; los descuentos se aplican por grupo. El stock mostrado es la suma de todas las sedes activas."
        actions={
          canWrite ? (
            <Link
              href="/admin/catalogo/nuevo"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-blue px-4 text-sm font-bold text-white hover:bg-brand-blue-dark"
            >
              <Plus className="h-4 w-4" />
              Nuevo ítem
            </Link>
          ) : null
        }
      />

      <form className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            name="q"
            defaultValue={query}
            placeholder="Buscar por nombre o SKU"
            className="h-10 w-full rounded-xl border border-slate-200 pl-10 pr-3 text-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15"
          />
        </div>
        <select
          name="kind"
          defaultValue={kind ?? ""}
          className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm sm:w-auto"
        >
          <option value="">Todos</option>
          <option value="PRODUCT">Productos</option>
          <option value="SERVICE">Servicios</option>
        </select>
        <SubmitButton className="h-10 rounded-xl bg-brand-navy px-4 text-sm font-bold text-white hover:bg-brand-blue" pendingLabel="Filtrando…">
          Filtrar
        </SubmitButton>
      </form>

      {items.length === 0 ? (
        <EmptyState
          title="No hay ítems para mostrar"
          description="Crea el primer producto o servicio del catálogo."
          action={
            canWrite ? (
              <Link
                href="/admin/catalogo/nuevo"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-blue px-4 text-sm font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                Crear ítem
              </Link>
            ) : null
          }
        />
      ) : (
        <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-bold">Ítem</th>
                  <th className="px-4 py-3 font-bold">Categoría</th>
                  <th className="px-4 py-3 font-bold">Precio</th>
                  <th className="px-4 py-3 font-bold">Stock general</th>
                  <th className="px-4 py-3 font-bold">Estado</th>
                  <th className="px-4 py-3 text-right font-bold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const stock = item.inventory.reduce((sum, entry) => sum + entry.quantity, 0);
                  const salesCount = salesByItem.get(item.id)?.size ?? 0;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-bold text-brand-navy">{item.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {item.sku} · {item.kind === "SERVICE" ? "Servicio" : "Producto"}
                          {item.isFeatured ? " · Destacado" : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{item.category?.name ?? "Sin categoría"}</td>
                      <td className="px-4 py-3 font-semibold text-brand-navy">
                        {formatMoney(item.price)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {item.kind === "SERVICE" ? "—" : stock}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={item.isActive ? "green" : "slate"}>
                          {item.isActive ? "Activo" : "Oculto"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/admin/catalogo/${item.id}`}
                            className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-brand-blue hover:bg-brand-blue/10"
                          >
                            {canWrite ? "Editar" : "Ver"}
                          </Link>
                          {canWrite ? (
                            <ActionForm action={toggleItemAction} successMessage="Estado actualizado.">
                              <input type="hidden" name="id" value={item.id} />
                              <SubmitButton variant="ghost" size="sm" pendingLabel="Cambiando…">
                                {item.isActive ? "Ocultar" : "Activar"}
                              </SubmitButton>
                            </ActionForm>
                          ) : null}
                          {canWrite ? (
                            <ActionForm action={deleteItemAction} successMessage="Ítem eliminado.">
                              <input type="hidden" name="id" value={item.id} />
                              <ConfirmSubmit
                                confirmMessage={`¿Eliminar "${item.name}"? ${
                                  salesCount > 0
                                    ? `También se borrarán ${salesCount} venta(s) completa(s), incluidas las líneas de otros productos. Desaparecen de los reportes y no se restaura el stock.`
                                    : "También se borra su historial de stock. No se restaura el stock."
                                } No se puede deshacer.`}
                                pendingLabel="Eliminando…"
                                variant="ghost"
                                className="h-auto rounded-lg px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50"
                              >
                                Eliminar
                              </ConfirmSubmit>
                            </ActionForm>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}