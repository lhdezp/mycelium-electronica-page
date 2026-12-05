import { requireUser, canAny } from "@/lib/auth-helpers";
import { PageHeader } from "@/components/admin/shared";
import { OfflineWorkspace } from "@/app/admin/offline/offline-workspace";
import { EmptyState } from "@/components/admin/shared";

export const dynamic = "force-dynamic";

export default async function OfflinePage() {
  const user = await requireUser();

  if (!canAny(user, ["INVENTORY_WRITE", "SALES_WRITE"])) {
    return (
      <div className="space-y-6">
        <PageHeader title="Modo offline" />
        <EmptyState
          title="No tenés permisos operativos"
          description="Necesitás permiso de inventario o ventas para trabajar sin conexión."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Modo offline"
        description="Caché de catálogo e inventario en IndexedDB. Los ajustes y ventas se guardan localmente y se sincronizan al reconectar, con resolución de conflictos visible."
      />
      <OfflineWorkspace />
    </div>
  );
}
