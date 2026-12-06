import { describe, expect, it } from "vitest";
import {
  ADMIN_ONLY_PERMISSIONS,
  PERMISSION_OPTIONS,
  WORKER_DEFAULT_PERMISSIONS,
  permissionLabel,
} from "@/lib/permissions";

describe("permissions", () => {
  it("keeps the admin-only permissions out of worker defaults", () => {
    for (const permission of ADMIN_ONLY_PERMISSIONS) {
      expect(WORKER_DEFAULT_PERMISSIONS).not.toContain(permission);
    }
  });

  it("declares every permission option with a label", () => {
    expect(PERMISSION_OPTIONS.length).toBeGreaterThan(0);
    for (const option of PERMISSION_OPTIONS) {
      expect(option.label.length).toBeGreaterThan(0);
    }
  });

  it("labels known permissions and falls back to the key", () => {
    expect(permissionLabel("USERS_MANAGE")).toBe("Gestionar usuarios");
    expect(permissionLabel("UNKNOWN")).toBe("UNKNOWN");
  });
});
