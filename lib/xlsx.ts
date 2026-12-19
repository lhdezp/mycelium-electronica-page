import "server-only";
import ExcelJS from "exceljs";
import type { Sale, SaleItem, Location, User, StockMovement, CatalogItem, Inventory, Category } from "@prisma/client";
import { db } from "@/lib/db";
import { cupToUsd, moneyToNumber } from "@/lib/money";

type SaleWithRelations = Sale & { location: Location; user: User; items: SaleItem[] };
type MovementWithRelations = StockMovement & {
  item: { id: string; name: string; sku: string };
  location: { id: string; name: string };
  user: { id: string; name: string };
};

const BRAND_NAVY = "FF0C2235";

type ReportRow = import("exceljs").Row;
type ReportCell = import("exceljs").CellValue;

function styleHeader(row: ReportRow) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_NAVY } };
    cell.alignment = { vertical: "middle" };
  });
  row.height = 22;
}

export async function salesWorkbook(
  sales: SaleWithRelations[],
  rangeLabel: string,
  creator?: string,
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = creator || "Catálogo web";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Ventas");
  sheet.columns = [
    { header: "Código", key: "code", width: 20 },
    { header: "Fecha", key: "date", width: 20 },
    { header: "Sede", key: "location", width: 20 },
    { header: "Usuario", key: "user", width: 22 },
    { header: "Cliente", key: "customer", width: 22 },
    { header: "Pago", key: "payment", width: 16 },
    { header: "Estado", key: "status", width: 12 },
    { header: "Subtotal", key: "subtotal", width: 14 },
    { header: "Descuento", key: "discount", width: 14 },
    { header: "Total (CUP)", key: "total", width: 14 },
    { header: "Moneda", key: "currency", width: 10 },
    { header: "Tasa CUP/USD", key: "rate", width: 14 },
    { header: "Total USD", key: "totalUsd", width: 14 },
    { header: "Ítems", key: "items", width: 60 },
  ];
  styleHeader(sheet.getRow(1));

  const paymentLabels: Record<string, string> = {
    CASH: "Efectivo",
    TRANSFER: "Transferencia",
    CARD: "Tarjeta",
    OTHER: "Otro",
  };

  for (const sale of sales) {
    const row = sheet.addRow({
      code: sale.code,
      date: new Intl.DateTimeFormat("es-419", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "America/Argentina/Buenos_Aires",
      }).format(sale.createdAt),
      location: sale.location.name,
      user: sale.user.name,
      customer: sale.customerName ?? "",
      payment: paymentLabels[sale.paymentMethod] ?? sale.paymentMethod,
      status: sale.status === "VOID" ? "Anulada" : "Completada",
      subtotal: moneyToNumber(sale.subtotal),
      discount: moneyToNumber(sale.discount),
      total: moneyToNumber(sale.total),
      currency: sale.currency,
      rate: sale.exchangeRateCupPerUsd,
      totalUsd: moneyToNumber(cupToUsd(sale.total, sale.exchangeRateCupPerUsd)),
      items: sale.items.map((item) => `${item.quantity}x ${item.name}`).join(", "),
    });
    row.getCell("subtotal").numFmt = '"$"#,##0.00';
    row.getCell("discount").numFmt = '"$"#,##0.00';
    row.getCell("total").numFmt = '"$"#,##0.00';
    row.getCell("totalUsd").numFmt = '"US$"#,##0.00';
  }

  const summary = workbook.addWorksheet("Resumen");
  summary.addRow(["Reporte de ventas"]).font = { bold: true, size: 16, color: { argb: BRAND_NAVY } };
  summary.addRow(["Período", rangeLabel]);
  summary.addRow([]);
  const header = summary.addRow(["Sede", "Operaciones", "Facturado", "Descuentos"]);
  styleHeader(header);

  const byLocation = new Map<string, { count: number; total: number; discount: number }>();
  for (const sale of sales) {
    const entry = byLocation.get(sale.location.name) ?? { count: 0, total: 0, discount: 0 };
    entry.count += 1;
    entry.total += moneyToNumber(sale.total);
    entry.discount += moneyToNumber(sale.discount);
    byLocation.set(sale.location.name, entry);
  }
  for (const [name, entry] of byLocation) {
    const row = summary.addRow([name, entry.count, entry.total, entry.discount]);
    row.getCell(3).numFmt = '"$"#,##0.00';
    row.getCell(4).numFmt = '"$"#,##0.00';
  }

  summary.addRow([]);
  const totalRow = summary.addRow([
    "TOTAL",
    sales.length,
    sales.reduce((sum, sale) => sum + moneyToNumber(sale.total), 0),
    sales.reduce((sum, sale) => sum + moneyToNumber(sale.discount), 0),
  ]);
  totalRow.font = { bold: true, color: { argb: BRAND_NAVY } };
  totalRow.getCell(3).numFmt = '"$"#,##0.00';
  totalRow.getCell(4).numFmt = '"$"#,##0.00';
  summary.columns = [
    { width: 24 },
    { width: 14 },
    { width: 16 },
    { width: 16 },
  ];

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function catalogWorkbook(creator?: string) {
  const items = await db.catalogItem.findMany({
    include: { category: true, inventory: true, images: { orderBy: { sortOrder: "asc" }, take: 1 } },
    orderBy: [{ kind: "asc" }, { name: "asc" }],
  });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = creator || "Catálogo web";
  const sheet = workbook.addWorksheet("Catálogo");

  sheet.columns = [
    { header: "SKU", key: "sku", width: 18 },
    { header: "Nombre", key: "name", width: 34 },
    { header: "Tipo", key: "kind", width: 12 },
    { header: "Categoría", key: "category", width: 20 },
    { header: "Precio", key: "price", width: 14 },
    { header: "Costo", key: "cost", width: 14 },
    { header: "Duración min", key: "duration", width: 14 },
    { header: "Garantía días", key: "warranty", width: 14 },
    { header: "Activo", key: "active", width: 10 },
    { header: "Destacado", key: "featured", width: 12 },
    { header: "Stock total", key: "stock", width: 12 },
    { header: "Imagen", key: "image", width: 50 },
    { header: "Descripción", key: "description", width: 70 },
  ];
  styleHeader(sheet.getRow(1));

  for (const item of items) {
    sheet.addRow({
      sku: item.sku,
      name: item.name,
      kind: item.kind === "SERVICE" ? "SERVICIO" : "PRODUCTO",
      category: item.category?.name ?? "Sin categoría",
      price: moneyToNumber(item.price),
      cost: moneyToNumber(item.cost),
      duration: item.durationMinutes ?? "",
      warranty: item.warrantyDays ?? "",
      active: item.isActive ? "SI" : "NO",
      featured: item.isFeatured ? "SI" : "NO",
      stock: item.kind === "PRODUCT" ? item.inventory.reduce((sum, entry) => sum + entry.quantity, 0) : "",
      image: item.images[0]?.url ?? "",
      description: item.description ?? "",
    });
  }

  sheet.getColumn("price").numFmt = '"$"#,##0.00';
  sheet.getColumn("cost").numFmt = '"$"#,##0.00';
  sheet.autoFilter = { from: "A1", to: "M1" };

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export type ImportSummary = {
  created: number;
  updated: number;
  skipped: number;
  errors: string[];
};

export async function importCatalogWorkbook(buffer: ArrayBuffer): Promise<ImportSummary> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(new Uint8Array(buffer)) as never);
  const sheet = workbook.worksheets[0];
  const summary: ImportSummary = { created: 0, updated: 0, skipped: 0, errors: [] };

  if (!sheet) {
    summary.errors.push("El archivo no tiene hojas.");
    return summary;
  }

  const header = sheet.getRow(1);
  const columns = new Map<string, number>();
  header.eachCell((cell, index) => {
    columns.set(String(cell.value ?? "").trim().toLowerCase(), index);
  });

  const get = (row: ReportRow, name: string) => {
    const index = columns.get(name.toLowerCase());
    return index ? row.getCell(index).value : null;
  };
  const text = (value: ReportCell) => String(value ?? "").trim();
  const num = (value: ReportCell) => {
    const parsed = Number(String(value ?? "").replace(/[^\d.,-]/g, "").replace(",", "."));
    return Number.isFinite(parsed) ? parsed : 0;
  };

  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const sku = text(get(row, "SKU")).toUpperCase();
    const name = text(get(row, "Nombre"));
    if (!sku || !name) {
      summary.skipped += 1;
      continue;
    }

    try {
      const categoryName = text(get(row, "Categoría")) || "Sin categoría";
      let category = await db.category.findFirst({
        where: { name: { equals: categoryName, mode: "insensitive" } },
      });
      if (!category) {
        const slugBase = categoryName
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");
        category = await db.category.create({
          data: {
            name: categoryName,
            slug: `${slugBase || "categoria"}-${Date.now().toString(36).slice(-4)}`,
          },
        });
      }

      const kindRaw = text(get(row, "Tipo")).toUpperCase();
      const kind = kindRaw.startsWith("SERV") ? "SERVICE" : "PRODUCT";
      const imageUrl = text(get(row, "Imagen"));
      const data = {
        kind: kind as "SERVICE" | "PRODUCT",
        name,
        categoryId: category.id,
        price: Number(num(get(row, "Precio")).toFixed(2)),
        cost: Number(num(get(row, "Costo")).toFixed(2)),
        durationMinutes: num(get(row, "Duración min")) || null,
        warrantyDays: num(get(row, "Garantía días")) || null,
        isActive: text(get(row, "Activo")).toUpperCase() !== "NO",
        isFeatured: text(get(row, "Destacado")).toUpperCase() === "SI",
        description: text(get(row, "Descripción")) || null,
      };

      const existing = await db.catalogItem.findUnique({ where: { sku } });
      if (existing) {
        await db.catalogItem.update({
          where: { id: existing.id },
          data: { ...data, version: { increment: 1 } },
        });
        summary.updated += 1;
      } else {
        const slugBase = name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");
        let slug = slugBase || `item-${Date.now().toString(36)}`;
        if (await db.catalogItem.findUnique({ where: { slug } })) {
          slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
        }
        await db.catalogItem.create({ data: { ...data, sku, slug } });
        summary.created += 1;
      }

      if (imageUrl) {
        const item = await db.catalogItem.findUnique({ where: { sku } });
        if (item) {
          const image = await db.itemImage.findFirst({ where: { itemId: item.id } });
          if (image) {
            await db.itemImage.update({ where: { id: image.id }, data: { url: imageUrl } });
          } else {
            await db.itemImage.create({ data: { itemId: item.id, url: imageUrl, alt: name } });
          }
        }
      }
    } catch (error) {
      summary.errors.push(
        `Fila ${rowNumber}: ${error instanceof Error ? error.message : "error desconocido"}`,
      );
    }
  }

  return summary;
}

/**
 * Inventory export workbook with stock levels by location.
 */
export async function inventoryWorkbook(
  locationIds?: string[] | null,
  creator?: string,
) {
  const [locations, products] = await Promise.all([
    db.location.findMany({
      where: locationIds
        ? { isActive: true, id: { in: locationIds } }
        : { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    db.catalogItem.findMany({
      where: { kind: "PRODUCT", isActive: true },
      include: {
        category: { select: { id: true, name: true } },
        inventory: {
          where: locationIds
            ? { locationId: { in: locationIds } }
            : { location: { isActive: true } },
          include: { location: { select: { id: true, name: true } } },
        },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = creator || "Catálogo web";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Inventario");

  const columns = [
    { header: "SKU", key: "sku", width: 18 },
    { header: "Producto", key: "name", width: 34 },
    { header: "Categoría", key: "category", width: 20 },
    { header: "Precio", key: "price", width: 14 },
    { header: "Costo", key: "cost", width: 14 },
    { header: "Stock total", key: "totalStock", width: 14 },
    { header: "Mínimo total", key: "totalMin", width: 14 },
    { header: "Estado", key: "status", width: 12 },
  ];

  // Add location columns dynamically
  for (const loc of locations) {
    columns.push({ header: loc.name, key: `loc_${loc.id}`, width: 14 });
  }

  sheet.columns = columns;
  styleHeader(sheet.getRow(1));

  for (const item of products) {
    const totalStock = item.inventory.reduce((sum, inv) => sum + inv.quantity, 0);
    const totalMin = item.inventory.reduce((sum, inv) => sum + inv.minQuantity, 0);
    const isLow = totalStock <= totalMin;

    const rowData: Record<string, ExcelJS.CellValue> = {
      sku: item.sku,
      name: item.name,
      category: item.category?.name ?? "Sin categoría",
      price: moneyToNumber(item.price),
      cost: moneyToNumber(item.cost),
      totalStock,
      totalMin,
      status: isLow ? "BAJO" : "OK",
    };

    for (const loc of locations) {
      const inv = item.inventory.find((i) => i.locationId === loc.id);
      rowData[`loc_${loc.id}`] = inv?.quantity ?? 0;
    }

    const row = sheet.addRow(rowData);
    row.getCell("price").numFmt = '"$"#,##0.00';
    row.getCell("cost").numFmt = '"$"#,##0.00';
    if (isLow) {
      row.getCell("status").fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFF9800" },
      };
    }
  }

  sheet.autoFilter = { from: "A1", to: `${String.fromCharCode(64 + columns.length)}1` };

  // Summary sheet
  const summary = workbook.addWorksheet("Resumen");
  summary.addRow(["Reporte de Inventario"]).font = { bold: true, size: 16, color: { argb: BRAND_NAVY } };
  summary.addRow(["Generado", new Date().toLocaleDateString("es-419")]);
  summary.addRow([]);

  const header = summary.addRow(["Sede", "Productos", "Unidades", "Bajo mínimo"]);
  styleHeader(header);

  for (const loc of locations) {
    const locItems = products.filter((p) => p.inventory.some((i) => i.locationId === loc.id));
    const locUnits = locItems.reduce(
      (sum, p) => sum + (p.inventory.find((i) => i.locationId === loc.id)?.quantity ?? 0),
      0,
    );
    const lowCount = locItems.filter((p) => {
      const inv = p.inventory.find((i) => i.locationId === loc.id);
      return inv && inv.quantity <= inv.minQuantity;
    }).length;

    summary.addRow([loc.name, locItems.length, locUnits, lowCount]);
  }

  summary.columns = [{ width: 24 }, { width: 12 }, { width: 12 }, { width: 14 }];

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

/**
 * Stock movement history export.
 */
export async function movementsWorkbook(
  movements: MovementWithRelations[],
  rangeLabel: string,
  creator?: string,
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = creator || "Catálogo web";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Movimientos");

  sheet.columns = [
    { header: "Fecha", key: "date", width: 20 },
    { header: "Tipo", key: "type", width: 14 },
    { header: "Sede", key: "location", width: 20 },
    { header: "Producto", key: "product", width: 30 },
    { header: "SKU", key: "sku", width: 18 },
    { header: "Cantidad", key: "quantity", width: 12 },
    { header: "Usuario", key: "user", width: 22 },
    { header: "Motivo", key: "reason", width: 40 },
    { header: "Referencia", key: "reference", width: 20 },
  ];
  styleHeader(sheet.getRow(1));

  const typeLabels: Record<string, string> = {
    PURCHASE: "Compra",
    SALE: "Venta",
    ADJUSTMENT: "Ajuste",
    TRANSFER: "Transferencia",
    RETURN: "Devolución",
  };

  for (const mov of movements) {
    sheet.addRow({
      date: new Intl.DateTimeFormat("es-419", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(mov.createdAt),
      type: typeLabels[mov.type] ?? mov.type,
      location: mov.location.name,
      product: mov.item.name,
      sku: mov.item.sku,
      quantity: mov.quantity,
      user: mov.user.name,
      reason: mov.reason ?? "",
      reference: mov.reference ?? "",
    });
  }

  sheet.autoFilter = { from: "A1", to: "I1" };

  // Summary by type
  const summary = workbook.addWorksheet("Resumen");
  summary.addRow(["Reporte de Movimientos"]).font = { bold: true, size: 16, color: { argb: BRAND_NAVY } };
  summary.addRow(["Período", rangeLabel]);
  summary.addRow([]);

  const header = summary.addRow(["Tipo", "Operaciones", "Unidades movidas"]);
  styleHeader(header);

  const byType = new Map<string, { count: number; units: number }>();
  for (const mov of movements) {
    const entry = byType.get(mov.type) ?? { count: 0, units: 0 };
    entry.count += 1;
    entry.units += Math.abs(mov.quantity);
    byType.set(mov.type, entry);
  }

  for (const [type, data] of byType) {
    summary.addRow([typeLabels[type] ?? type, data.count, data.units]);
  }

  summary.columns = [{ width: 20 }, { width: 14 }, { width: 18 }];

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

/**
 * Product sales ranking export (full list, no limit).
 */
export async function productSalesWorkbook(
  items: Array<{
    id: string | null;
    name: string;
    sku: string;
    kind: string;
    categoryId: string | null;
    categoryName: string | null;
    quantity: number;
    total: number;
    salesCount: number;
  }>,
  rangeLabel: string,
  creator?: string,
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = creator || "Catálogo web";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Productos vendidos");

  sheet.columns = [
    { header: "Ranking", key: "rank", width: 10 },
    { header: "SKU", key: "sku", width: 18 },
    { header: "Producto", key: "name", width: 34 },
    { header: "Tipo", key: "kind", width: 12 },
    { header: "Categoría", key: "category", width: 20 },
    { header: "Unidades", key: "quantity", width: 12 },
    { header: "Facturado", key: "total", width: 16 },
    { header: "Operaciones", key: "salesCount", width: 14 },
    { header: "Precio unitario prom.", key: "avgPrice", width: 18 },
  ];
  styleHeader(sheet.getRow(1));

  items.forEach((item, index) => {
    const row = sheet.addRow({
      rank: index + 1,
      sku: item.sku,
      name: item.name,
      kind: item.kind === "SERVICE" ? "SERVICIO" : "PRODUCTO",
      category: item.categoryName ?? "Sin categoría",
      quantity: item.quantity,
      total: item.total,
      salesCount: item.salesCount,
      avgPrice: item.quantity > 0 ? item.total / item.quantity : 0,
    });
    row.getCell("total").numFmt = '"$"#,##0.00';
    row.getCell("avgPrice").numFmt = '"$"#,##0.00';
  });

  sheet.autoFilter = { from: "A1", to: "I1" };

  // Summary
  const summary = workbook.addWorksheet("Resumen");
  summary.addRow(["Ranking de Productos"]).font = { bold: true, size: 16, color: { argb: BRAND_NAVY } };
  summary.addRow(["Período", rangeLabel]);
  summary.addRow([]);

  const totalUnits = items.reduce((sum, i) => sum + i.quantity, 0);
  const totalRevenue = items.reduce((sum, i) => sum + i.total, 0);
  const productCount = items.filter((i) => i.kind === "PRODUCT").length;
  const serviceCount = items.filter((i) => i.kind === "SERVICE").length;

  summary.addRow(["Total productos", productCount]);
  summary.addRow(["Total servicios", serviceCount]);
  summary.addRow(["Unidades vendidas", totalUnits]);
  summary.addRow(["Facturación total", totalRevenue]).getCell(2).numFmt = '"$"#,##0.00';

  summary.columns = [{ width: 20 }, { width: 16 }];

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
