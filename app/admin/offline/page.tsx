import { can, canAny, requireUser } from "@/lib/auth-helpers";
import { PageHeader, EmptyState } from "@/components/admin/shared";
import { OfflineWorkspace } from "@/app/admin/offline/offline-workspace";

export const dynamic = "force-dynamic";

export default async function OfflinePage() {
  const user = await requireUser();

  if (!canAny(user, ["INVENTORY_WRITE", "SALES_WRITE"])) {
    return (
      <div className="space-y-6">
        <PageHeader title="Modo offline" />
        <EmptyState
          title="No tienes permisos operativos"
          description="Necesitas permiso de inventario o ventas para trabajar sin conexión."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Modo offline"
        description="Ventas e inventario funcionan sin conexión: el catálogo, precios por sede, descuentos y stock se guardan en el dispositivo, y las operaciones se sincronizan al reconectar."
      />
      <OfflineWorkspace
        canSell={can(user, "SALES_WRITE")}
        canAdjust={can(user, "INVENTORY_WRITE")}
      />
    </div>
  );
}
