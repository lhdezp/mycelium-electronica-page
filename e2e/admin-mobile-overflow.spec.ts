import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const adminRoutes = [
  "/admin",
  "/admin/catalogo",
  "/admin/categorias",
  "/admin/descuentos",
  "/admin/anuncios",
  "/admin/sedes",
  "/admin/inventario",
  "/admin/ventas",
  "/admin/offline",
  "/admin/reportes",
  "/admin/agente",
  "/admin/imagenes",
  "/admin/redes",
  "/admin/ia",
  "/admin/usuarios",
  "/admin/ajustes",
];

function readDotEnv() {
  const file = path.join(process.cwd(), ".env");
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(file, "utf8")
      .split("\n")
      .filter((line) => line.includes("=") && !line.trim().startsWith("#"))
      .map((line) => {
        const index = line.indexOf("=");
        return [
          line.slice(0, index).trim(),
          line.slice(index + 1).trim().replace(/^["']|["']$/g, ""),
        ];
      }),
  );
}

const dotenv = readDotEnv();
const adminUser = process.env.SEED_ADMIN_USERNAME ?? dotenv.SEED_ADMIN_USERNAME;
const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? dotenv.SEED_ADMIN_PASSWORD;

test.describe("admin mobile layout", () => {
  test.skip(!adminUser || !adminPassword, "Requires a seeded admin user.");

  test.setTimeout(180_000);

  for (const width of [320, 360, 390, 414]) {
    test(`no admin page overflows horizontally at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });

      await page.goto("/login");
      await page.locator("#username").fill(adminUser ?? "");
      await page.locator("#password").fill(adminPassword ?? "");
      await page.locator('button[type="submit"]').click();
      await page.waitForURL(/\/admin/);

      for (const route of adminRoutes) {
        await page.goto(route);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `${route} overflows horizontally at ${width}px`).toBeLessThanOrEqual(1);
      }
    });
  }
});
