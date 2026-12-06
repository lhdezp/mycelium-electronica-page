import { expect, test } from "@playwright/test";

test("login page renders the credentials form", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: /acceso administración/i })).toBeVisible();
  await expect(page.locator("#username")).toBeVisible();
  await expect(page.locator("#password")).toBeVisible();
});

test("offline page is reachable", async ({ page }) => {
  await page.goto("/offline");
  await expect(page.getByRole("heading", { name: /sin conexión/i })).toBeVisible();
});
