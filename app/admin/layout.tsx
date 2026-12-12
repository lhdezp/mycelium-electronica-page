import type { Metadata } from "next";
import { requireUser } from "@/lib/auth-helpers";
import { getSettings } from "@/lib/settings";
import { AdminShell } from "@/components/admin/admin-shell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Administración", template: "%s | Panel Mycelium" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [user, settings] = await Promise.all([requireUser(), getSettings()]);

  return (
    <AdminShell
      logoUrl={settings.logoUrl}
      user={{
        name: user.name,
        username: user.username,
        role: user.role,
        permissions: user.permissions,
      }}
    >
      {children}
    </AdminShell>
  );
}
